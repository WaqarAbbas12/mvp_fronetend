import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.auth import current_user
from app.core.config import settings
from app.main import app


class AsyncContext:
    async def __aenter__(self):
        return None

    async def __aexit__(self, exc_type, exc_value, traceback):
        return False


class FakeConnection:
    def __init__(self):
        self.user = None
        self.session_hash = None

    def transaction(self):
        return AsyncContext()

    async def fetchrow(self, query, *values):
        if "INSERT INTO serodeep_auth.users" in query:
            self.user = {
                "id": str(uuid4()),
                "email": values[0],
                "full_name": values[1],
                "workspace_name": values[2],
                "role": values[4],
            }
            return self.user
        if "FROM serodeep_auth.sessions AS s" in query:
            return self.user if self.session_hash == values[0] else None
        return None

    async def execute(self, query, *values):
        if "INSERT INTO serodeep_auth.sessions" in query:
            self.session_hash = values[0]


class FakeAcquire:
    def __init__(self, connection):
        self.connection = connection

    async def __aenter__(self):
        return self.connection

    async def __aexit__(self, exc_type, exc_value, traceback):
        return False


class FakePool:
    def __init__(self):
        self.connection = FakeConnection()

    def acquire(self):
        return FakeAcquire(self.connection)

    async def fetchrow(self, query, *values):
        return await self.connection.fetchrow(query, *values)

    async def execute(self, query, *values):
        return await self.connection.execute(query, *values)


TEST_USER = {
    "id": "workflow-test-user",
    "email": "workflow@example.invalid",
    "name": "Workflow Test",
    "role": "workspace_admin",
    "permissions": [
        "upload_models",
        "run_sample_models",
        "validate_server_paths",
        "run_server_paths",
        "download_reports",
    ],
}


class BacktrackingWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.report_directory = tempfile.TemporaryDirectory()
        self.original_report_directory = settings.REPORT_OUTPUT_DIR
        settings.REPORT_OUTPUT_DIR = Path(self.report_directory.name)
        app.dependency_overrides.clear()
        app.dependency_overrides[current_user] = lambda: dict(TEST_USER)
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()
        settings.REPORT_OUTPUT_DIR = self.original_report_directory
        self.report_directory.cleanup()

    def test_public_catalog_and_auth_provider_status(self):
        providers = self.client.get("/api/v1/auth/providers")
        self.assertEqual(providers.status_code, 200)
        self.assertTrue(providers.json()["email_password"])

        catalog = self.client.get("/api/v1/backtrack/sample-models")
        self.assertEqual(catalog.status_code, 200)
        self.assertEqual(catalog.json()["count"], 4)
        self.assertTrue(all(sample["name"] and sample["description"] for sample in catalog.json()["samples"]))

    def test_sample_to_report_download_and_follow_up(self):
        result = self.client.post(
            "/api/v1/backtrack/sample/sklearn-pipeline-standard-scaler"
        )
        self.assertEqual(result.status_code, 200, result.text)
        response = result.json()
        analysis = response["data"]
        self.assertEqual(analysis["model_type"], "LogisticRegression")
        self.assertIn("StandardScaler", analysis["reconstructed"]["pipeline_order"])
        self.assertTrue(response["docx_download_url"])

        history = self.client.get("/api/v1/backtrack/reports")
        self.assertEqual(history.status_code, 200)
        self.assertEqual(len(history.json()["reports"]), 1)
        report = history.json()["reports"][0]
        self.assertEqual(report["model_type"], "LogisticRegression")
        self.assertEqual(report["artifact_name"], "sklearn-pipeline-standard-scaler.pkl")

        download = self.client.get(response["docx_download_url"])
        self.assertEqual(download.status_code, 200)
        self.assertTrue(download.content.startswith(b"PK"))

        context = {
            "model_type": analysis["model_type"],
            "summary": analysis["genai_narrative"]["executive_summary"],
            "confidence": round(analysis["confidence_score"] * 100),
            "pipeline": analysis["reconstructed"]["pipeline_order"],
            "parameters": [
                {"name": name, "value": value}
                for name, value in analysis["detected"]["hyperparameters"].items()
            ],
            "attributes": [
                {"name": name, "value": value}
                for name, value in analysis["detected"]["fitted_attributes"].items()
            ],
            "claims": analysis["inferred"],
        }
        follow_up = self.client.post(
            "/api/v1/backtrack/follow-up",
            json={"question": "What preprocessing steps were used?", "context": context},
        )
        self.assertEqual(follow_up.status_code, 200, follow_up.text)
        self.assertIn("StandardScaler", follow_up.json()["answer"])

        app.dependency_overrides[current_user] = lambda: {**TEST_USER, "id": "other-user"}
        isolated_history = self.client.get("/api/v1/backtrack/reports")
        self.assertEqual(isolated_history.status_code, 200)
        self.assertEqual(isolated_history.json()["reports"], [])

    def test_email_signup_creates_viewer_session_and_sample_access(self):
        app.dependency_overrides.clear()
        pool = FakePool()

        async def get_test_pool():
            return pool

        with (
            patch("app.api.v1.endpoints.auth.get_pool", new=get_test_pool),
            patch("app.core.auth.get_pool", new=get_test_pool),
            TestClient(app, base_url="https://testserver") as client,
        ):
            registration = client.post(
                "/api/v1/auth/register",
                json={
                    "email": "viewer@example.com",
                    "password": "a-long-enough-test-password",
                    "workspace_name": "Test Workspace",
                },
            )
            self.assertEqual(registration.status_code, 201, registration.text)
            self.assertEqual(registration.json()["user"]["role"], "viewer")

            session = client.get("/api/v1/auth/me")
            self.assertEqual(session.status_code, 200, session.text)
            self.assertIn("run_sample_models", session.json()["permissions"])
            self.assertNotIn("upload_models", session.json()["permissions"])

            sample = client.post(
                "/api/v1/backtrack/sample/sklearn-pipeline-standard-scaler"
            )
            self.assertEqual(sample.status_code, 200, sample.text)

    def test_sample_artifacts_all_run_successfully(self):
        catalog = self.client.get("/api/v1/backtrack/sample-models").json()
        for sample in catalog["samples"]:
            with self.subTest(sample=sample["model_id"]):
                result = self.client.post(
                    f"/api/v1/backtrack/sample/{sample['model_id']}"
                )
                self.assertEqual(result.status_code, 200, result.text)
                self.assertEqual(result.json()["status"], "success")


if __name__ == "__main__":
    unittest.main()
