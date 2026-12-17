resource "aws_eip" "learnhub" {
  domain = "vpc"

  tags = {
    Name = "${local.name_prefix}-eip"
  }
}

resource "aws_eip_association" "learnhub" {
  instance_id   = aws_instance.learnhub.id
  allocation_id = aws_eip.learnhub.id
}
