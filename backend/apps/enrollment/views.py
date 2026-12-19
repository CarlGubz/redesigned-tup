from django.shortcuts import get_object_or_404
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.accounts.permissions import IsRegistrar

from . import services
from .models import AcademicTerm, EnrollmentApplication, EnrollmentDocument, Section
from .serializers import (
    AcademicTermSerializer,
    ApplicationListSerializer,
    ApplicationSerializer,
    DocumentReviewSerializer,
    DocumentSerializer,
    SectionSerializer,
    SetSectionsSerializer,
    TransitionSerializer,
)


def error_response(exc: services.EnrollmentError) -> Response:
    return Response({"detail": exc.errors[0], "errors": exc.errors}, status=status.HTTP_400_BAD_REQUEST)


class TermViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AcademicTerm.objects.prefetch_related("fees")
    serializer_class = AcademicTermSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    @action(detail=False)
    def active(self, request):
        term = self.get_queryset().filter(is_active=True).first()
        if not term:
            return Response({"detail": "No active term."}, status=404)
        return Response(self.get_serializer(term).data)


class SectionViewSet(viewsets.ReadOnlyModelViewSet):
    """Section offerings. Filter with ?term=&program=&year_level="""

    serializer_class = SectionSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = Section.objects.all()
        params = self.request.query_params
        term = params.get("term") or AcademicTerm.objects.filter(is_active=True).values_list("pk", flat=True).first()
        qs = qs.filter(term_id=term)
        if params.get("program"):
            qs = qs.filter(subject__program_id=params["program"])
        if params.get("year_level"):
            qs = qs.filter(subject__year_level=params["year_level"])
        return services.sections_with_seats(qs).order_by("subject__year_level", "subject__code", "code")


class ApplicationViewSet(mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """
    Students: create/edit their own application, pick sections, upload documents, submit, cancel.
    Registrar: list everything (`?status=`, `?search=`), review documents and move applications along.
    """

    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filterset_fields = ["status", "term", "program", "campus", "student_type"]
    search_fields = ["reference_no", "student__email", "student__first_name", "student__last_name"]
    ordering_fields = ["submitted_at", "updated_at", "created_at"]

    def get_queryset(self):
        qs = EnrollmentApplication.objects.select_related("term", "program", "campus", "student").prefetch_related("documents", "logs__actor")
        if self.request.query_params.get("scope") == "all" and self.request.user.is_registrar:
            return qs
        return qs.filter(student=self.request.user)

    def get_serializer_class(self):
        return ApplicationListSerializer if self.action == "list" else ApplicationSerializer

    def perform_create(self, serializer):
        user = self.request.user
        app = serializer.save(student=user)
        services._log(app, "", app.status, user, "Application started")

    def _own_app(self, pk) -> EnrollmentApplication:
        return get_object_or_404(EnrollmentApplication, pk=pk, student=self.request.user)

    @action(detail=True, methods=["put"], serializer_class=SetSectionsSerializer)
    def sections(self, request, pk=None):
        app = self._own_app(pk)
        ser = SetSectionsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            services.set_sections(app, ser.validated_data["section_ids"])
        except services.EnrollmentError as exc:
            return error_response(exc)
        return Response(ApplicationSerializer(app, context={"request": request}).data)

    @action(detail=True, methods=["post"], serializer_class=DocumentSerializer, url_path="documents")
    def upload_document(self, request, pk=None):
        app = self._own_app(pk)
        if not app.is_editable:
            return Response({"detail": "Documents can only be uploaded while the application is editable."}, status=400)
        ser = DocumentSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        upload = ser.validated_data["file"]
        # Replace an earlier upload of the same type
        app.documents.filter(doc_type=ser.validated_data["doc_type"]).delete()
        doc = ser.save(application=app, original_name=upload.name[:255])
        return Response(DocumentSerializer(doc, context={"request": request}).data, status=201)

    @action(detail=True, methods=["delete"], url_path=r"documents/(?P<doc_id>\d+)")
    def delete_document(self, request, pk=None, doc_id=None):
        app = self._own_app(pk)
        if not app.is_editable:
            return Response({"detail": "Documents can no longer be changed."}, status=400)
        doc = get_object_or_404(EnrollmentDocument, pk=doc_id, application=app)
        doc.file.delete(save=False)
        doc.delete()
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        app = self._own_app(pk)
        try:
            services.submit(app, request.user)
        except services.EnrollmentError as exc:
            return error_response(exc)
        return Response(ApplicationSerializer(app, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        app = self._own_app(pk)
        try:
            services.cancel(app, request.user)
        except services.EnrollmentError as exc:
            return error_response(exc)
        return Response(ApplicationSerializer(app, context={"request": request}).data)

    # ---------------------------- registrar ---------------------------- #
    @action(detail=True, methods=["post"], permission_classes=[IsRegistrar], serializer_class=TransitionSerializer)
    def transition(self, request, pk=None):
        app = get_object_or_404(EnrollmentApplication, pk=pk)
        ser = TransitionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            services.registrar_transition(app, ser.validated_data["status"], request.user, ser.validated_data.get("remarks", ""))
        except services.EnrollmentError as exc:
            return error_response(exc)
        return Response(ApplicationSerializer(app, context={"request": request}).data)

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[IsRegistrar],
        serializer_class=DocumentReviewSerializer,
        url_path=r"documents/(?P<doc_id>\d+)/review",
    )
    def review_document(self, request, pk=None, doc_id=None):
        doc = get_object_or_404(EnrollmentDocument, pk=doc_id, application_id=pk)
        ser = DocumentReviewSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        doc.review_status = ser.validated_data["review_status"]
        doc.review_note = ser.validated_data.get("review_note", "")
        doc.save(update_fields=["review_status", "review_note"])
        return Response(DocumentSerializer(doc, context={"request": request}).data)

    @action(detail=False, permission_classes=[IsRegistrar])
    def summary(self, request):
        from django.db.models import Count

        term = request.query_params.get("term") or AcademicTerm.objects.filter(is_active=True).values_list("pk", flat=True).first()
        counts = dict(
            EnrollmentApplication.objects.filter(term_id=term).values_list("status").annotate(n=Count("id")).values_list("status", "n")
        )
        return Response({s: counts.get(s, 0) for s in EnrollmentApplication.Status.values})
