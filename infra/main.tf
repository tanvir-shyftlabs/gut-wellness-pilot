# Catalog modules only (./modules, copied from the Atlas catalog). See INFRA.md before changing it.

module "cloud_run" {
  source              = "./modules/web-service"
  name                = var.project
  image               = var.image
  port                = 8080
  size                = "small"
  public              = true
  network             = "projects/smooth-ace-479910-g0/global/networks/default"
  subnetwork          = "projects/smooth-ace-479910-g0/regions/us-central1/subnetworks/default"
  deletion_protection = !var.allow_destroy
  tags                = merge(var.tags, { "atlas-service" = "gcp_cloud-run" })
  project_id          = var.project_id
  region              = var.region
}

# AI-Pilot [AAP-848]: private study service behind IAP, same image as cloud_run
module "cloud_run_study" {
  source              = "./modules/web-service"
  name                = "${var.project}-study"
  image               = var.image
  port                = 8080
  size                = "small"
  public              = false
  iap_enabled         = true
  service_account     = var.study_service_account_email
  network             = "projects/smooth-ace-479910-g0/global/networks/default"
  subnetwork          = "projects/smooth-ace-479910-g0/regions/us-central1/subnetworks/default"
  deletion_protection = !var.allow_destroy
  tags                = merge(var.tags, { "atlas-service" = "gcp_cloud-run" })
  project_id          = var.project_id
  region              = var.region
  env = {
    APP_MODE     = "study"
    GCP_PROJECT  = var.project_id
    IAP_AUDIENCE = var.study_iap_audience
  }
}

# AI-Pilot [AAP-848]: private admin service behind IAP, same image as cloud_run
module "cloud_run_admin" {
  source              = "./modules/web-service"
  name                = "${var.project}-admin"
  image               = var.image
  port                = 8080
  size                = "small"
  public              = false
  iap_enabled         = true
  service_account     = var.admin_service_account_email
  network             = "projects/smooth-ace-479910-g0/global/networks/default"
  subnetwork          = "projects/smooth-ace-479910-g0/regions/us-central1/subnetworks/default"
  deletion_protection = !var.allow_destroy
  tags                = merge(var.tags, { "atlas-service" = "gcp_cloud-run" })
  project_id          = var.project_id
  region              = var.region
  env = {
    APP_MODE     = "admin"
    GCP_PROJECT  = var.project_id
    IAP_AUDIENCE = var.admin_iap_audience
  }
}

module "artifact_registry" {
  source     = "./modules/registry"
  name       = var.project
  tags       = merge(var.tags, { "atlas-service" = "gcp_artifact-registry" })
  project_id = var.project_id
  region     = var.region
}
