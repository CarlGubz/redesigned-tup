from django.urls import path

from .views import ChatView, FeedbackView, SuggestionsView

urlpatterns = [
    path("", ChatView.as_view(), name="chat"),
    path("suggestions/", SuggestionsView.as_view(), name="chat-suggestions"),
    path("feedback/", FeedbackView.as_view(), name="chat-feedback"),
]
