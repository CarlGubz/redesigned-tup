from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("campuses", views.CampusViewSet, basename="campus")
router.register("colleges", views.CollegeViewSet, basename="college")
router.register("programs", views.ProgramViewSet, basename="program")
router.register("posts", views.PostViewSet, basename="post")
router.register("events", views.EventViewSet, basename="event")
router.register("faqs", views.FAQViewSet, basename="faq")
router.register("offices", views.OfficeViewSet, basename="office")
router.register("opportunities", views.OpportunityViewSet, basename="opportunity")
router.register("concerns", views.ConcernViewSet, basename="concern")

urlpatterns = [
    path("stats/", views.site_stats, name="stats"),
    path("search/", views.global_search, name="search"),
    path("", include(router.urls)),
]
