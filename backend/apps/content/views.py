from django.conf import settings
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import mixins, permissions, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .models import FAQ, Campus, College, Concern, Event, Office, Opportunity, Post, Program
from .serializers import (
    CampusSerializer,
    CollegeDetailSerializer,
    CollegeSerializer,
    ConcernSerializer,
    EventSerializer,
    FAQSerializer,
    OfficeSerializer,
    OpportunitySerializer,
    PostDetailSerializer,
    PostListSerializer,
    ProgramSerializer,
)


class CampusViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Campus.objects.all()
    serializer_class = CampusSerializer
    lookup_field = "slug"
    pagination_class = None


class CollegeViewSet(viewsets.ReadOnlyModelViewSet):
    lookup_field = "slug"
    pagination_class = None

    def get_queryset(self):
        return College.objects.annotate(program_count=Count("programs")).prefetch_related("programs")

    def get_serializer_class(self):
        return CollegeDetailSerializer if self.action == "retrieve" else CollegeSerializer


class ProgramViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Program.objects.select_related("college")
    serializer_class = ProgramSerializer
    lookup_field = "slug"
    filterset_fields = ["level", "college__acronym", "is_open_for_enrollment"]
    search_fields = ["name", "code", "college__name"]
    pagination_class = None


class PostViewSet(viewsets.ReadOnlyModelViewSet):
    """
    News, announcements and advisories.

    Query params: `category`, `campus` (slug), `is_featured=true`, `q`.
    On PostgreSQL, `q` uses full-text search (websearch syntax) ranked by relevance.
    """

    lookup_field = "slug"
    filterset_fields = ["category", "is_featured"]

    def get_queryset(self):
        qs = Post.objects.filter(is_published=True, published_at__lte=timezone.now()).select_related("campus", "author")
        campus = self.request.query_params.get("campus")
        if campus:
            qs = qs.filter(campus__slug=campus)
        return qs

    def get_serializer_class(self):
        return PostDetailSerializer if self.action == "retrieve" else PostListSerializer

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        term = self.request.query_params.get("q", "").strip()
        if not term:
            return queryset
        if settings.IS_POSTGRES:
            from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector

            vector = SearchVector("title", weight="A") + SearchVector("excerpt", weight="B") + SearchVector("body", weight="C")
            query = SearchQuery(term, search_type="websearch")
            return queryset.annotate(rank=SearchRank(vector, query)).filter(rank__gt=0.01).order_by("-rank", "-published_at")
        return queryset.filter(Q(title__icontains=term) | Q(body__icontains=term))


class EventViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = EventSerializer
    lookup_field = "slug"
    filterset_fields = ["kind"]
    pagination_class = None

    def get_queryset(self):
        qs = Event.objects.select_related("campus")
        if self.request.query_params.get("upcoming") == "true":
            today = timezone.localdate()
            qs = qs.filter(Q(ends_on__gte=today) | Q(ends_on__isnull=True, starts_on__gte=today))
        return qs


class FAQViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = FAQ.objects.filter(is_active=True)
    serializer_class = FAQSerializer
    filterset_fields = ["category"]
    search_fields = ["question", "answer"]
    pagination_class = None


class OfficeViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Office.objects.all()
    serializer_class = OfficeSerializer
    lookup_field = "slug"
    filterset_fields = ["group"]
    pagination_class = None


class OpportunityViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Opportunity.objects.filter(is_active=True)
    serializer_class = OpportunitySerializer
    filterset_fields = ["kind"]


class ConcernViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """Anyone can file a concern; signed-in users can list their own."""

    serializer_class = ConcernSerializer
    throttle_scope = "auth"

    def get_permissions(self):
        if self.action == "create":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        return Concern.objects.filter(submitted_by=self.request.user).select_related("office")

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        serializer.save(submitted_by=user)


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def site_stats(_request):
    """Numbers shown on the homepage. Enrolled count can be overridden via env."""
    import os

    from apps.enrollment.models import EnrollmentApplication

    return Response(
        {
            "enrolled_students": int(os.getenv("STAT_ENROLLED_STUDENTS", "0"))
            or EnrollmentApplication.objects.filter(status=EnrollmentApplication.Status.ENROLLED).count(),
            "full_time_faculty": int(os.getenv("STAT_FULL_TIME_FACULTY", "0")),
            "colleges": College.objects.count(),
            "programs": Program.objects.count(),
            "campuses": Campus.objects.count(),
        }
    )


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def global_search(request):
    """One search box for the whole site: posts, programs, offices, FAQs."""
    term = request.query_params.get("q", "").strip()
    if len(term) < 2:
        return Response({"posts": [], "programs": [], "offices": [], "faqs": []})
    posts = Post.objects.filter(is_published=True).filter(Q(title__icontains=term) | Q(excerpt__icontains=term))[:5]
    programs = Program.objects.select_related("college").filter(Q(name__icontains=term) | Q(code__icontains=term))[:5]
    offices = Office.objects.filter(Q(name__icontains=term) | Q(description__icontains=term))[:5]
    faqs = FAQ.objects.filter(is_active=True).filter(Q(question__icontains=term) | Q(answer__icontains=term))[:5]
    ctx = {"request": request}
    return Response(
        {
            "posts": PostListSerializer(posts, many=True, context=ctx).data,
            "programs": ProgramSerializer(programs, many=True).data,
            "offices": OfficeSerializer(offices, many=True).data,
            "faqs": FAQSerializer(faqs, many=True).data,
        }
    )
