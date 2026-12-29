variable "project" {
  description = "Project slug; names every resource."
  type        = string
}

variable "region" {
  description = "Cloud region (Azure: location)."
  type        = string
}

variable "project_id" {
  description = "GCP project id."
  type        = string
}

variable "tags" {
  description = "Tags on every resource (GCP: labels), for cost and usage reports. Set per environment."
  type        = map(string)
  default     = {}
}

variable "allow_destroy" {
  description = "Lift deletion protection; only Atlas's destroy sets it, just before tearing down."
  type        = bool
  default     = false
}

variable "image" {
  description = "Container image; the deploy workflow pushes the real one."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}
