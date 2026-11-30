.PHONY: build rust-wasm

build:
	docker compose build txt_reader

rust-wasm:
	docker buildx build --target rust-artifacts --output type=local,dest=. .
