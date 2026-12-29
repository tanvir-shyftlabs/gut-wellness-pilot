output "repository_url" {
  description = "Push and pull URL for images."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.this.repository_id}"
}

output "id" {
  description = "Repository id."
  value       = google_artifact_registry_repository.this.id
}
