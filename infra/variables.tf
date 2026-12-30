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

# AI-Pilot [AAP-839]: notification email for monitoring alerts
variable "alert_email" {
  description = "Email for alert notifications. Alerts deploy but notify nobody until `alert_email` is set. Set it in the tfvars file."
  type        = string
  default     = ""

  validation {
    condition     = var.alert_email == "" || can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "alert_email must be empty or a valid email address."
  }
}

# AI-Pilot [AAP-839]: billing account id for the budget
variable "billing_account" {
  description = "Billing account id (XXXXXX-XXXXXX-XXXXXX). Budget is not created until `billing_account` is set. Set it in the tfvars file."
  type        = string
  default     = ""

  validation {
    condition     = var.billing_account == "" || can(regex("^[A-Z0-9]{6}-[A-Z0-9]{6}-[A-Z0-9]{6}$", var.billing_account))
    error_message = "billing_account must be empty or look like XXXXXX-XXXXXX-XXXXXX."
  }
}

# AI-Pilot [AAP-839]: switch for the monthly budget
variable "create_budget" {
  description = "Create the monthly budget when `billing_account` is also set."
  type        = bool
  default     = true
}

# AI-Pilot [AAP-848]: service account the study service runs as
variable "study_service_account_email" {
  description = "Service account email for the study service (roles/datastore.viewer). Created by hand, see docs/DEPLOY.md Part B."
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]@[a-z0-9-]+\\.iam\\.gserviceaccount\\.com$", var.study_service_account_email))
    error_message = "study_service_account_email must be a service account email (name@project.iam.gserviceaccount.com)."
  }
}

# AI-Pilot [AAP-848]: service account the admin service runs as
variable "admin_service_account_email" {
  description = "Service account email for the admin service (roles/datastore.user). Created by hand, see docs/DEPLOY.md Part B."
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]@[a-z0-9-]+\\.iam\\.gserviceaccount\\.com$", var.admin_service_account_email))
    error_message = "admin_service_account_email must be a service account email (name@project.iam.gserviceaccount.com)."
  }
}

# AI-Pilot [AAP-848]: IAP audience for the study service; empty fails closed (503)
variable "study_iap_audience" {
  description = "Signed Header JWT Audience from the study service's IAP settings. Empty until IAP is on; the service answers 503 not_configured until set."
  type        = string
  default     = ""

  validation {
    condition     = var.study_iap_audience == "" || can(regex("^/projects/[0-9]+/(locations/[a-z0-9-]+/services/[a-z0-9-]+|global/backendServices/[0-9]+)$", var.study_iap_audience))
    error_message = "study_iap_audience must be empty or an IAP audience starting with /projects/<project-number>/."
  }
}

# AI-Pilot [AAP-848]: IAP audience for the admin service; empty fails closed (503)
variable "admin_iap_audience" {
  description = "Signed Header JWT Audience from the admin service's IAP settings. Empty until IAP is on; the service answers 503 not_configured until set."
  type        = string
  default     = ""

  validation {
    condition     = var.admin_iap_audience == "" || can(regex("^/projects/[0-9]+/(locations/[a-z0-9-]+/services/[a-z0-9-]+|global/backendServices/[0-9]+)$", var.admin_iap_audience))
    error_message = "admin_iap_audience must be empty or an IAP audience starting with /projects/<project-number>/."
  }
}
