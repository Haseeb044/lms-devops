locals {
  common_tags = {
    Project     = "LearnHub"
    Environment = var.environment
    ManagedBy   = "Terraform"
    Owner       = "Haseeb044"
  }

  name_prefix = "${var.project_name}-${var.environment}"
}
