terraform {
  required_version = ">= 1.10"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "7.46.2"
    }
  }

  # Filled per environment at init: -backend-config=envs/<stage>.backend.hcl
  backend "gcs" {}
}
