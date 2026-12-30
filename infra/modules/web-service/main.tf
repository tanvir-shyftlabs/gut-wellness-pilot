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
  sizes = {
    small  = { cpu = "1", memory = "512Mi", max_instances = 2 }
    medium = { cpu = "1", memory = "1Gi", max_instances = 5 }
    large  = { cpu = "2", memory = "2Gi", max_instances = 10 }
  }
  size = local.sizes[var.size]
}

resource "google_cloud_run_v2_service" "this" {
  project             = var.project_id
  name                = var.name
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = var.deletion_protection
  labels              = local.labels
  # AI-Pilot [AAP-848]: IAP in Terraform so a later apply never turns it off
  iap_enabled = var.iap_enabled

  lifecycle {
    precondition {
      condition     = length(var.name) <= 49
      error_message = "Cloud Run service names are at most 49 characters."
    }
    # The deploy workflow rolls the image; a later apply must not put the first one back.
    ignore_changes = [client, client_version, template[0].containers[0].image]
  }

  template {
    labels          = local.labels
    service_account = var.service_account
    encryption_key  = var.kms_key_name

    # Direct VPC egress: private addresses go through the network, everything else straight to the internet.
    dynamic "vpc_access" {
      for_each = var.network == null ? [] : [1]
      content {
        egress = "PRIVATE_RANGES_ONLY"
        network_interfaces {
          network    = var.network
          subnetwork = var.subnetwork
        }
      }
    }

    scaling {
      min_instance_count = 0
      max_instance_count = local.size.max_instances
    }

    containers {
      image = var.image

      ports {
        container_port = var.port
      }

      resources {
        limits = {
          cpu    = local.size.cpu
          memory = local.size.memory
        }
        cpu_idle = true
      }

      dynamic "env" {
        for_each = var.env
        content {
          name  = env.key
          value = env.value
        }
      }
    }
  }
}

# Unauthenticated access only when the service is meant to be public.
resource "google_cloud_run_v2_service_iam_member" "public_invoker" {
  count    = var.public ? 1 : 0
  project  = google_cloud_run_v2_service.this.project
  location = google_cloud_run_v2_service.this.location
  name     = google_cloud_run_v2_service.this.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}
