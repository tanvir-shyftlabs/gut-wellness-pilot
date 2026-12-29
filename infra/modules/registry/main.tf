terraform {
  required_version = ">= 1.10"
  required_providers {
    google = { source = "hashicorp/google", version = "7.46.2" }
  }
}

locals {
  labels = merge(
    { for k, v in var.tags : lower(k) => replace(lower(v), "/[^a-z0-9_-]/", "_") },
    { managed-by = "atlas" },
  )
}

# One Docker repository: immutable tags, only the newest images kept.
resource "google_artifact_registry_repository" "this" {
  project       = var.project_id
  location      = var.region
  repository_id = var.name
  format        = "DOCKER"
  description   = "Images for ${var.name} (atlas)"
  labels        = local.labels
  kms_key_name  = var.kms_key_name

  docker_config {
    immutable_tags = true
  }

  cleanup_policy_dry_run = false
  cleanup_policies {
    id     = "keep-newest"
    action = "KEEP"
    most_recent_versions {
      keep_count = var.keep_images
    }
  }
}
