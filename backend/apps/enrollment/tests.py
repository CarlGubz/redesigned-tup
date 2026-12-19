from decimal import Decimal
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.content.models import Campus, Program

from .models import EnrollmentApplication, Section


def pdf(name="doc.pdf"):
    return SimpleUploadedFile(name, b"%PDF-1.4 test", content_type="application/pdf")


class EnrollmentFlowTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_portal", verbosity=0)
        cls.student = User.objects.create_user("juan@example.com", "Str0ng-pass!", first_name="Juan", last_name="Cruz")
        cls.registrar = User.objects.create_user("reg@example.com", "Str0ng-pass!", role=User.Role.REGISTRAR)
        cls.program = Program.objects.get(code="BSCS")
        cls.campus = Campus.objects.get(code="TUPM")

    def _create_app(self):
        self.client.force_authenticate(self.student)
        res = self.client.post(
            "/api/enrollment/applications/",
            {
                "program": self.program.id, "campus": self.campus.id, "student_type": "freshman", "year_level": 1,
                "birth_date": "2008-05-01", "sex": "male", "address": "Manila", "contact_number": "09171234567",
                "guardian_name": "Maria Cruz", "guardian_contact": "09170000000", "last_school_attended": "Manila Science HS",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.data)
        return res.data["id"]

    def test_full_happy_path(self):
        app_id = self._create_app()
        sections = Section.objects.filter(subject__program=self.program, code="BSCS-1A")
        res = self.client.put(f"/api/enrollment/applications/{app_id}/sections/", {"section_ids": [s.id for s in sections]}, format="json")
        self.assertEqual(res.status_code, 200, res.data)

        # Submitting before documents are uploaded lists what's missing
        res = self.client.post(f"/api/enrollment/applications/{app_id}/submit/")
        self.assertEqual(res.status_code, 400)
        self.assertTrue(any("Upload" in e for e in res.data["errors"]))

        for doc_type in ["admission_slip", "report_card", "birth_certificate", "good_moral", "id_photo"]:
            res = self.client.post(f"/api/enrollment/applications/{app_id}/documents/", {"doc_type": doc_type, "file": pdf()}, format="multipart")
            self.assertEqual(res.status_code, 201, res.data)

        res = self.client.post(f"/api/enrollment/applications/{app_id}/submit/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "submitted")
        # Free tuition: undergrad pays only fees not covered by RA 10931 (ID validation 100.00)
        self.assertEqual(Decimal(res.data["assessment"]["total_due"]), Decimal("100.00"))
        self.assertTrue(res.data["assessment"]["free_tuition_applied"])

        # Student can't approve their own application
        res = self.client.post(f"/api/enrollment/applications/{app_id}/transition/", {"status": "enrolled"})
        self.assertEqual(res.status_code, 403)

        self.client.force_authenticate(self.registrar)
        res = self.client.post(f"/api/enrollment/applications/{app_id}/transition/", {"status": "enrolled"})
        self.assertEqual(res.status_code, 400)  # must go through review first
        for status in ["under_review", "for_payment", "enrolled"]:
            res = self.client.post(f"/api/enrollment/applications/{app_id}/transition/", {"status": status})
            self.assertEqual(res.status_code, 200, res.data)

        self.student.refresh_from_db()
        self.assertEqual(self.student.role, User.Role.STUDENT)
        self.assertTrue(self.student.student_number.startswith("TUPM-"))

    def test_revision_requires_remarks_and_allows_resubmit(self):
        app_id = self._create_app()
        app = EnrollmentApplication.objects.get(pk=app_id)
        app.status = "submitted"
        app.save()
        self.client.force_authenticate(self.registrar)
        res = self.client.post(f"/api/enrollment/applications/{app_id}/transition/", {"status": "for_revision"})
        self.assertEqual(res.status_code, 400)
        res = self.client.post(f"/api/enrollment/applications/{app_id}/transition/", {"status": "for_revision", "remarks": "Blurry ID photo"})
        self.assertEqual(res.status_code, 200)
        self.client.force_authenticate(self.student)
        res = self.client.patch(f"/api/enrollment/applications/{app_id}/", {"address": "Ermita, Manila"}, format="json")
        self.assertEqual(res.status_code, 200)

    def test_full_section_blocks_submission(self):
        app_id = self._create_app()
        section = Section.objects.filter(subject__program=self.program, code="BSCS-1A").first()
        section.capacity = 0
        section.save()
        self.client.put(f"/api/enrollment/applications/{app_id}/sections/", {"section_ids": [section.id]}, format="json")
        for doc_type in ["admission_slip", "report_card", "birth_certificate", "good_moral", "id_photo"]:
            self.client.post(f"/api/enrollment/applications/{app_id}/documents/", {"doc_type": doc_type, "file": pdf()}, format="multipart")
        res = self.client.post(f"/api/enrollment/applications/{app_id}/submit/")
        self.assertEqual(res.status_code, 400)
        self.assertIn("full", res.data["detail"])

    def test_rejects_sections_from_other_program_and_bad_files(self):
        app_id = self._create_app()
        other = Section.objects.exclude(subject__program=self.program).first()
        res = self.client.put(f"/api/enrollment/applications/{app_id}/sections/", {"section_ids": [other.id]}, format="json")
        self.assertEqual(res.status_code, 400)
        bad = SimpleUploadedFile("virus.exe", b"MZ", content_type="application/octet-stream")
        res = self.client.post(f"/api/enrollment/applications/{app_id}/documents/", {"doc_type": "id_photo", "file": bad}, format="multipart")
        self.assertEqual(res.status_code, 400)

    def test_one_application_per_term_and_privacy(self):
        self._create_app()
        res = self.client.post("/api/enrollment/applications/", {"program": self.program.id, "campus": self.campus.id, "student_type": "freshman"}, format="json")
        self.assertEqual(res.status_code, 400)
        other = User.objects.create_user("other@example.com", "Str0ng-pass!")
        self.client.force_authenticate(other)
        res = self.client.get("/api/enrollment/applications/")
        self.assertEqual(res.data["count"], 0)


class ChatbotTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_portal", verbosity=0)

    def test_offline_mode_answers_from_faq(self):
        with self.settings(CHATBOT={**__import__("django.conf").conf.settings.CHATBOT, "PROVIDER": "offline"}):
            res = self.client.post("/api/chat/", {"message": "Is tuition free?"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertIn("10931", res.data["reply"])
        self.assertEqual(res.data["provider"], "offline")
        # follow-up keeps the same session
        res2 = self.client.post("/api/chat/", {"message": "What about freshmen documents?", "session_id": res.data["session_id"]}, format="json")
        self.assertEqual(res2.data["session_id"], res.data["session_id"])

    def test_llm_failure_falls_back(self):
        from apps.chatbot.services import llm

        with mock.patch.object(llm, "generate", side_effect=llm.LLMError("boom")):
            res = self.client.post("/api/chat/", {"message": "How do I enroll online?"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["provider"], "offline-fallback")
        self.assertTrue(res.data["sources"])

    def test_llm_receives_context(self):
        from apps.chatbot.services import llm

        captured = {}

        def fake(system, messages):
            captured["system"] = system
            return llm.LLMResult("Sure!", "openai", "test")

        with mock.patch.object(llm, "generate", side_effect=fake):
            res = self.client.post("/api/chat/", {"message": "Where are the campuses?"}, format="json")
        self.assertEqual(res.data["reply"], "Sure!")
        self.assertIn("TUP Visayas", captured["system"])


class ContentApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_portal", verbosity=0)

    def test_public_endpoints(self):
        for url in ["/api/posts/", "/api/colleges/", "/api/campuses/", "/api/faqs/", "/api/stats/", "/api/enrollment/terms/active/", "/api/events/?upcoming=true"]:
            self.assertEqual(self.client.get(url).status_code, 200, url)
        res = self.client.get("/api/posts/?q=enrollment")
        self.assertGreaterEqual(res.data["count"], 1)
        res = self.client.get("/api/search/?q=computer")
        self.assertTrue(res.data["programs"])

    def test_concern_gets_reference_number(self):
        from apps.content.models import Office

        office = Office.objects.get(name="University Registrar")
        res = self.client.post("/api/concerns/", {"name": "Ana", "email": "ana@example.com", "subject": "TOR request", "message": "How long?", "office": office.id})
        self.assertEqual(res.status_code, 201)
        self.assertTrue(res.data["reference_no"].startswith("TUP-C-"))
