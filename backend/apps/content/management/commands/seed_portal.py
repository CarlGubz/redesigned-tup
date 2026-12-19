"""
Seed the portal with starter data so the site, enrollment flow and chatbot work out of the box.

    python manage.py seed_portal              # content + an open enrollment term
    python manage.py seed_portal --demo-users # also creates a registrar and a student account

Everything here is SAMPLE data for development. Campus names and emails come from
tup.edu.ph; addresses, programs, fees, FAQs and posts must be verified and replaced
by the university's offices before going live (all of it is editable in /admin).
"""
import secrets
from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.content.models import FAQ, Campus, College, Event, Office, Opportunity, Post, Program
from apps.enrollment.models import AcademicTerm, Section, Subject, TermFee

CAMPUSES = [
    ("TUP Manila", "TUPM", "Ayala Blvd., Ermita, Manila", "tup@tup.edu.ph", "https://www.tup.edu.ph", True),
    ("TUP Cavite", "TUPC", "Dasmariñas, Cavite", "cavite@tup.edu.ph", "https://www.tupcavite.edu.ph", False),
    ("TUP Taguig", "TUPT", "Western Bicutan, Taguig City", "tup.taguig@tup.edu.ph", "https://www.tupt.edu.ph", False),
    ("TUP Visayas", "TUPV", "Talisay City, Negros Occidental", "visayas@tup.edu.ph", "https://www.tupvisayas.edu.ph", False),
]

COLLEGES = [
    ("College of Science", "COS", "#1D4ED8", [
        ("BSCS", "Bachelor of Science in Computer Science", "undergraduate", 4),
        ("BSIT", "Bachelor of Science in Information Technology", "undergraduate", 4),
        ("BSES", "Bachelor of Science in Environmental Science", "undergraduate", 4),
    ]),
    ("College of Engineering", "COE", "#B91C1C", [
        ("BSCE", "Bachelor of Science in Civil Engineering", "undergraduate", 5),
        ("BSEE", "Bachelor of Science in Electrical Engineering", "undergraduate", 5),
        ("BSME", "Bachelor of Science in Mechanical Engineering", "undergraduate", 5),
        ("BSECE", "Bachelor of Science in Electronics Engineering", "undergraduate", 5),
    ]),
    ("College of Industrial Education", "CIE", "#047857", [
        ("BTVTED", "Bachelor of Technical-Vocational Teacher Education", "undergraduate", 4),
        ("MAIE", "Master of Arts in Industrial Education", "graduate", 2),
    ]),
    ("College of Industrial Technology", "CIT", "#B45309", [
        ("BET-MT", "Bachelor of Engineering Technology major in Mechanical Technology", "undergraduate", 4),
        ("BET-ET", "Bachelor of Engineering Technology major in Electronics Technology", "undergraduate", 4),
    ]),
    ("College of Architecture and Fine Arts", "CAFA", "#7C3AED", [
        ("BSARCH", "Bachelor of Science in Architecture", "undergraduate", 5),
        ("BFA", "Bachelor of Fine Arts", "undergraduate", 4),
    ]),
    ("College of Liberal Arts", "CLA", "#0E7490", [
        ("BSENTREP", "Bachelor of Science in Entrepreneurship", "undergraduate", 4),
        ("BSHM", "Bachelor of Science in Hospitality Management", "undergraduate", 4),
    ]),
]

OFFICES = [
    ("Board of Regents", "administration", "Governing board of the university."),
    ("Office of the President", "administration", "Executive leadership of the university."),
    ("VP for Academic Affairs", "administration", "Curriculum, faculty and academic standards."),
    ("VP for Administration and Finance", "administration", "Finance, HR, procurement and facilities."),
    ("VP for Research and Extension", "administration", "Research, innovation and community extension."),
    ("VP for Planning, Development & Special Concerns", "administration", "Institutional planning and development."),
    ("Integrated Research and Training Center", "center", "Research and training programs."),
    ("University Registrar", "support", "Enrollment, student records, transcripts, certifications and student numbers."),
    ("Office of Student Affairs", "support", "Student organizations, discipline, privileges and student welfare."),
    ("Scholarship Office", "support", "Scholarships, grants and financial assistance."),
    ("University Medical and Dental Clinic", "support", "Health services and medical clearances."),
    ("Industrial Relations and Job Placement Office", "support", "On-the-job training, industry partners and job placement."),
    ("University Information Technology Center", "support", "Student email, portal accounts and campus IT services."),
    ("University Library", "support", "Library services, e-resources and library clearances."),
    ("Accounting / Cashier", "support", "Assessment of fees and payments."),
]

FAQS = [
    ("enrollment", "How do I enroll online?",
     "Create an account on the portal, then open [Enroll](/enroll). Choose your program and campus, fill in your personal "
     "details, pick your subjects and sections, upload the required documents, and submit. The Registrar reviews your "
     "application and you can follow its status on your [dashboard](/dashboard)."),
    ("enrollment", "What documents do freshmen need for enrollment?",
     "Freshmen upload: notice of admission/admission test result, Form 138 (report card), PSA birth certificate, "
     "certificate of good moral character, and a 2x2 ID photo. Bring the originals when the Registrar asks for verification."),
    ("enrollment", "What documents do transferees need?",
     "Transferees upload: transcript of records (or copy of grades), honorable dismissal, PSA birth certificate, "
     "certificate of good moral character and a 2x2 ID photo."),
    ("enrollment", "What happens after I submit my enrollment application?",
     "Your application goes to the Registrar for review. Its status changes from Submitted → Under review → "
     "For payment/assessment → Officially enrolled. If something is missing it is marked 'Needs revision' with remarks, "
     "and you can fix and resubmit it from your dashboard."),
    ("enrollment", "Can I change my subjects after submitting?",
     "You can change subjects while your application is still a draft or marked 'Needs revision'. After that, "
     "contact the University Registrar through the [Help Desk](/contact) for adding/dropping."),
    ("tuition", "Is tuition free at TUP?",
     "Qualified undergraduate students in state universities are covered by Republic Act 10931 (Universal Access to "
     "Quality Tertiary Education Act), which covers tuition and miscellaneous fees. Graduate programs are not covered. "
     "Your assessment on the enrollment page shows exactly what is covered for you."),
    ("tuition", "How do I see my assessment of fees?",
     "Your assessment is computed automatically from your selected subjects and appears in the Review step of "
     "enrollment and on your dashboard."),
    ("admission", "How do I apply for admission as a freshman?",
     "Freshman applicants take the TUP admission test. Watch the [Announcements](/news?category=announcement) for the "
     "application schedule and requirements, then enroll online once you receive your notice of admission."),
    ("admission", "Does TUP accept foreign students?",
     "Yes. Foreign applicants should contact the University Registrar for the additional requirements such as "
     "student visa documents."),
    ("scholarship", "How can I apply for a scholarship?",
     "Scholarship openings are posted in [Announcements](/news?category=announcement). For questions, contact the "
     "Scholarship Office through the [Help Desk](/contact)."),
    ("general", "Where are the TUP campuses?",
     "TUP has four campuses: TUP Manila (main), TUP Cavite, TUP Taguig and TUP Visayas. See [Campuses](/campuses)."),
    ("general", "How do I send a concern to a specific office?",
     "Use the [Help Desk form](/contact), choose the office, and describe your concern. You get a reference number to "
     "track it."),
    ("student_life", "How do I join a student organization?",
     "Student organizations are accredited by the Office of Student Affairs. Recruitment announcements are posted "
     "in the [News](/news) section at the start of each semester."),
]

POSTS = [
    ("announcement", "Online enrollment for the new semester is now open",
     "Online enrollment is now open for continuing students, freshmen and transferees.\n\n"
     "## How to enroll\n1. Create or sign in to your portal account.\n2. Go to **Enroll** and complete each step.\n"
     "3. Track your status on your dashboard.\n\n*Sample post seeded for development — replace with the official advisory.*",
     True, True),
    ("advisory", "Class and work arrangement advisory",
     "Sample advisory format for class suspensions or remote learning arrangements (RSL/RAL). "
     "Pinned advisories appear at the top of the homepage.\n\n*Sample post seeded for development.*",
     False, False),
    ("news", "TUP programs undergo higher-level accreditation",
     "Sample news article. Editors publish news from **Admin → University content → Posts**, with a cover image, "
     "campus and tags.\n\n*Sample post seeded for development.*",
     True, False),
    ("news", "TUP graduates excel in licensure examinations",
     "Sample news article about board exam performance.\n\n*Sample post seeded for development.*",
     False, False),
    ("president", "Ang Kwento ni Prez: building a unified TUP",
     "Sample entry for the President's column.\n\n*Sample post seeded for development.*",
     False, False),
]


class Command(BaseCommand):
    help = "Seed starter content, an open enrollment term and (optionally) demo users."

    def add_arguments(self, parser):
        parser.add_argument("--demo-users", action="store_true", help="Create demo registrar and student accounts")

    @transaction.atomic
    def handle(self, *args, **opts):
        today = timezone.localdate()

        campuses = {}
        for name, code, address, email, site, main in CAMPUSES:
            campuses[code], _ = Campus.objects.update_or_create(
                code=code, defaults=dict(name=name, address=address, email=email, website=site, is_main=main)
            )
        manila = campuses["TUPM"]

        programs = {}
        for order, (cname, acr, color, progs) in enumerate(COLLEGES):
            college, _ = College.objects.update_or_create(
                acronym=acr, defaults=dict(name=cname, accent_color=color, order=order, campus=manila,
                                           description=f"The {cname} of the Technological University of the Philippines.")
            )
            for code, pname, level, years in progs:
                programs[code], _ = Program.objects.update_or_create(
                    code=code, defaults=dict(college=college, name=pname, level=level, duration_years=years)
                )

        for name, group, desc in OFFICES:
            Office.objects.update_or_create(name=name, defaults=dict(group=group, description=desc,
                                                                     handles_concerns=group == "support"))

        for i, (cat, q, a) in enumerate(FAQS):
            FAQ.objects.update_or_create(question=q, defaults=dict(category=cat, answer=a, order=i))

        for i, (cat, title, body, featured, pinned) in enumerate(POSTS):
            Post.objects.update_or_create(
                title=title,
                defaults=dict(category=cat, body=body, is_featured=featured, is_pinned=pinned, campus=manila,
                              published_at=timezone.now() - timedelta(days=i)),
            )

        Opportunity.objects.update_or_create(
            title="Supply and delivery of laboratory equipment (sample)",
            defaults=dict(kind="bid", mode="Public Bidding", deadline=today + timedelta(days=21)),
        )
        Opportunity.objects.update_or_create(
            title="Contract of Service — IT support staff (sample)",
            defaults=dict(kind="career", mode="Contract of Service", deadline=today + timedelta(days=30)),
        )

        # ------------------------- enrollment -------------------------- #
        year = today.year if today.month >= 6 else today.year - 1
        term, _ = AcademicTerm.objects.update_or_create(
            school_year=f"{year}-{year + 1}",
            semester=AcademicTerm.Semester.SECOND if today.month in (11, 12, 1, 2, 3, 4) else AcademicTerm.Semester.FIRST,
            defaults=dict(
                enrollment_opens=today - timedelta(days=7),
                enrollment_closes=today + timedelta(days=45),
                classes_start=today + timedelta(days=50),
                is_active=True,
                max_units=Decimal("30"),
                tuition_per_unit=Decimal("300.00"),
                free_tuition_undergrad=True,
            ),
        )
        for fee_name, amount, applies, covered in [
            ("Registration fee", "150.00", "all", True),
            ("Library fee", "150.00", "all", True),
            ("Medical & dental fee", "100.00", "all", True),
            ("Athletic fee", "100.00", "all", True),
            ("ID validation", "100.00", "all", False),
            ("Graduate school development fee", "500.00", "graduate", False),
        ]:
            TermFee.objects.update_or_create(term=term, name=fee_name,
                                             defaults=dict(amount=Decimal(amount), applies_to=applies, covered_by_free_tuition=covered))

        curricula = {
            "BSCS": [("CS101", "Introduction to Computing", 3), ("CS102", "Computer Programming 1", 3),
                     ("MATH101", "Mathematics in the Modern World", 3), ("GE101", "Understanding the Self", 3),
                     ("GE102", "Readings in Philippine History", 3), ("PE101", "Physical Activity Towards Health and Fitness 1", 2),
                     ("NSTP1", "National Service Training Program 1", 3)],
            "BSIT": [("IT101", "Introduction to Computing", 3), ("IT102", "Computer Programming 1", 3),
                     ("MATH101", "Mathematics in the Modern World", 3), ("GE101", "Understanding the Self", 3),
                     ("PE101", "Physical Activity Towards Health and Fitness 1", 2), ("NSTP1", "National Service Training Program 1", 3)],
            "BSCE": [("CE101", "Civil Engineering Orientation", 2), ("MATH111", "Calculus 1", 4), ("CHEM101", "Chemistry for Engineers", 4),
                     ("DRAW101", "Engineering Drawing", 1), ("GE101", "Understanding the Self", 3), ("NSTP1", "National Service Training Program 1", 3)],
            "MAIE": [("IE501", "Foundations of Industrial Education", 3), ("IE502", "Research Methods in Education", 3),
                     ("IE503", "Curriculum Development", 3)],
        }
        slots = ["MW 07:30-09:00", "MW 09:00-10:30", "TTh 07:30-09:00", "TTh 10:30-12:00", "F 08:00-11:00", "Sat 08:00-11:00", "MW 13:00-14:30"]
        for pcode, subjects in curricula.items():
            program = programs[pcode]
            for i, (scode, title, units) in enumerate(subjects):
                subj, _ = Subject.objects.update_or_create(
                    program=program, code=scode, defaults=dict(title=title, units=Decimal(units), year_level=1, semester=term.semester)
                )
                for block in ("A", "B"):
                    Section.objects.update_or_create(
                        term=term, subject=subj, code=f"{pcode}-1{block}",
                        defaults=dict(schedule=slots[(i + (block == "B") * 3) % len(slots)],
                                      room=f"Rm {200 + i}{block}", instructor="TBA", capacity=40),
                    )

        for title, kind, start, end in [
            ("Online enrollment period", "academic", term.enrollment_opens, term.enrollment_closes),
            ("Start of classes", "academic", term.classes_start, None),
            ("Last day of adding/dropping of subjects", "deadline", term.classes_start + timedelta(days=14), None),
            ("Midterm examinations", "academic", term.classes_start + timedelta(days=60), term.classes_start + timedelta(days=65)),
        ]:
            Event.objects.update_or_create(title=title, defaults=dict(kind=kind, starts_on=start, ends_on=end, campus=manila))

        # Django-admin permission groups
        from django.contrib.auth.models import Group, Permission

        groups = {
            "Registrar": Permission.objects.filter(content_type__app_label="enrollment"),
            "Content editors": Permission.objects.filter(content_type__app_label="content").exclude(content_type__model="concern"),
            "Help desk": Permission.objects.filter(content_type__app_label="content", content_type__model="concern"),
        }
        for name, perms in groups.items():
            group, _ = Group.objects.get_or_create(name=name)
            group.permissions.set(perms)

        self.stdout.write(self.style.SUCCESS(f"Seeded content and active term: {term}"))

        if opts["demo_users"]:
            for email, role, first, last in [
                ("registrar@demo.tup.edu.ph", User.Role.REGISTRAR, "Rita", "Registrar"),
                ("student@demo.tup.edu.ph", User.Role.APPLICANT, "Juan", "Dela Cruz"),
            ]:
                password = secrets.token_urlsafe(10)
                user, _ = User.objects.update_or_create(
                    email=email, defaults=dict(role=role, first_name=first, last_name=last, is_staff=role == User.Role.REGISTRAR)
                )
                user.set_password(password)
                user.save()
                if role == User.Role.REGISTRAR:
                    user.groups.add(Group.objects.get(name="Registrar"), Group.objects.get(name="Help desk"))
                self.stdout.write(f"  {role:<10} {email}  password: {password}")
            self.stdout.write(self.style.WARNING("Demo passwords are shown once. Never run --demo-users in production."))
