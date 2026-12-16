---
"@caiquebrito/nodum-core": minor
"@caiquebrito/nodum-cli": minor
"@caiquebrito/nodum-query": minor
"@caiquebrito/nodum-mcp": minor
"@caiquebrito/nodum-server": minor
---

Dart/Flutter support (spec 080): `.dart` files are now parsed for classes, mixins, enums, extensions, functions, methods, complexity, duplicate signals and same-file `calls`. `package:` imports resolve through each package's own `pubspec.yaml`, including across packages in a monorepo; `dart:` and pub dependencies are left unresolved. Custom parsers can implement the new optional `Parser.loadImportContext()` to pass project-level configuration to `resolveImport()`.
