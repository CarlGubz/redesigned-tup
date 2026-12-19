from rest_framework.permissions import BasePermission


class IsRegistrar(BasePermission):
    """Registrar staff and administrators."""

    message = "Only registrar staff can perform this action."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.is_registrar)
