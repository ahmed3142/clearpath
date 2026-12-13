"""Errors whose message is safe and useful to show to the person using the app."""


class InputError(ValueError):
    """The input cannot be processed. The message says why, in plain words."""

    status_code = 422


class NotFoundError(InputError):
    """What was asked for does not exist."""

    status_code = 404
