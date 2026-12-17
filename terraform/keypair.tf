# Key pair created from the locally generated public key only.
# The matching private key never leaves .secrets/ (gitignored).

resource "aws_key_pair" "learnhub" {
  key_name   = var.key_name
  public_key = file(pathexpand(var.ssh_public_key_path))

  tags = {
    Name = var.key_name
  }
}
