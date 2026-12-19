from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ApplicationViewSet, SectionViewSet, TermViewSet

router = DefaultRouter()
router.register("terms", TermViewSet, basename="term")
router.register("sections", SectionViewSet, basename="section")
router.register("applications", ApplicationViewSet, basename="application")

urlpatterns = [path("", include(router.urls))]
