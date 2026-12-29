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

module "artifact_registry" {
  source     = "./modules/registry"
  name       = var.project
  tags       = merge(var.tags, { "atlas-service" = "gcp_artifact-registry" })
  project_id = var.project_id
  region     = var.region
}
