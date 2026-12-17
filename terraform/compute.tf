# Ubuntu 24.04 LTS AMI published by Canonical (used when var.ami_id is empty).
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
}

resource "aws_instance" "learnhub" {
  ami                    = var.ami_id != "" ? var.ami_id : data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.learnhub.id]
  key_name               = aws_key_pair.learnhub.key_name

  # IMDSv2 is required (IMDSv1 disabled) to prevent SSRF credential theft.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
    instance_metadata_tags      = "disabled"
  }

  root_block_device {
    volume_size           = var.disk_size_gb
    volume_type           = "gp3"
    encrypted             = true
    delete_on_termination = true

    tags = {
      Name = "${local.name_prefix}-root"
    }
  }

  # The instance is fully configured by Ansible (Stage 6).
  user_data = <<-EOF
    #!/bin/bash
    echo "LearnHub instance bootstrapped - configuration is managed by Ansible" > /etc/learnhub-bootstrap
  EOF

  tags = {
    Name = "${local.name_prefix}-ec2"
    Role = "minikube-single-node"
  }
}
