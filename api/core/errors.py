"""Friendly, non-technical errors returned to the browser."""


class FriendlyError(Exception):
    """An error whose message is safe and helpful to show a professor."""

    def __init__(self, message: str, status_code: int = 400, code: str = "error"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def sign_in_again() -> FriendlyError:
    return FriendlyError(
        "Your sign-in has expired. Please sign in again and try once more.",
        status_code=401,
        code="auth_required",
    )


def service_not_set_up(part: str) -> FriendlyError:
    return FriendlyError(
        f"Chalkwise is not fully set up yet ({part}). Please ask the person who "
        "installed Chalkwise to finish the setup guide.",
        status_code=503,
        code="not_configured",
    )
