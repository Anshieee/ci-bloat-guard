# Security Policy

## Supported Versions

Security fixes are applied to the latest minor release on the `main` branch.

| Version | Supported |
| :--- | :--- |
| 0.1.x | Yes |

## Security Design Principles

- **Least-Privilege Permissions:** `ci-bloat-guard` only requires `actions: read` (to inspect workflow runs/jobs), `contents: read` (if reading local test reports), and `pull-requests: write` (only if `post-comment: true`).
- **No Code Execution of Untrusted Tests:** Static bloat scanning operates purely on unified diff patches and file metadata without executing user code.
- **No External Telemetry:** The action communicates exclusively with the GitHub API configured in the Actions runtime environment.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public issue. Instead, report it privately via GitHub Security Advisories on this repository, including steps to reproduce and potential impact. We aim to acknowledge reports within 72 hours.
