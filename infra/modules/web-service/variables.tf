variable "name" {
  description = "Project slug; names every resource."
  type        = string
  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{1,62}$", var.name))
    error_message = "name must be lowercase letters, digits and hyphens."
  }
}

variable "project_id" {
  description = "GCP project the resources are created in."
  type        = string
}

variable "region" {
  description = "GCP region for regional resources."
  type        = string
}

variable "image" {
  description = "Container image to run."
  type        = string
}

variable "port" {
  description = "Port the container listens on."
  type        = number
  default     = 3000
}

variable "size" {
  description = "small | medium | large, mapped to Cloud Run cpu, memory and max instances."
  type        = string
  default     = "small"
  validation {
    condition     = contains(["small", "medium", "large"], var.size)
    error_message = "size must be small, medium or large."
  }
}

variable "env" {
  description = "Plain environment variables; put secrets in Secret Manager, not here."
  type        = map(string)
  default     = {}
}

variable "public" {
  description = "Allow unauthenticated invocations (allUsers run.invoker)."
  type        = bool
  default     = true
}

# AI-Pilot [AAP-848]: put Identity-Aware Proxy in front of the service
variable "iap_enabled" {
  description = "Turn on Identity-Aware Proxy directly on the service; use with public = false."
  type        = bool
  default     = false
}

variable "service_account" {
  description = "Service account email the service runs as; null uses the default compute account."
  type        = string
  default     = null
}

variable "network" {
  description = "VPC network the service sends private traffic into (direct VPC egress); null keeps it off any network."
  type        = string
  default     = null
}

variable "subnetwork" {
  description = "Subnet in region the service takes its addresses from; set with network."
  type        = string
  default     = null
}

variable "deletion_protection" {
  description = "Block terraform destroy of the service."
  type        = bool
  default     = false
}

variable "kms_key_name" {
  description = "Cloud KMS key (in region) encrypting the container image; null uses Google-managed keys."
  type        = string
  default     = null
}

variable "tags" {
  description = "Labels on every resource; keys and values are lower-cased."
  type        = map(string)
  default     = {}
}
