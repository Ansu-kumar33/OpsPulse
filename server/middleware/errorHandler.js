export function errorHandler(error, _request, response, _next) {
  if (error?.code === 11000) {
    return response.status(409).json({ error: "A record with that value already exists." });
  }

  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return response.status(400).json({ error: "The submitted data is invalid." });
  }

  console.error("Request failed due to an internal server error.");
  return response.status(500).json({ error: "An unexpected server error occurred." });
}
