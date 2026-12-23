---
name: Build and dependency files
description: Rules for pom.xml, package.json, Gradle and other files that decide which libraries a project uses
applyTo: "**/pom.xml,**/package.json,**/package-lock.json,**/build.gradle,**/build.gradle.kts,**/settings.gradle,**/settings.gradle.kts,**/requirements.txt"
---

# Editing build and dependency files

These files decide what code ends up in the project. A wrong version can break every build in the team, pull in a vulnerable or unlicensed library, or simply not exist in the company's artifact repository, which serves only approved versions.

- **Don't add, remove or upgrade a dependency or plugin** unless the user asked for that exact change, with the version, in this conversation.
- **Never look up "the latest version" on the internet, never guess a version number, and never take one from memory.** What you remember is out of date, and the artifact repository may not serve it. Use the version already in this file, in its parent POM or BOM (`dependencyManagement`), or in the lock file.
- **"Upgrade to the latest" or "a newer version" doesn't name a version.** Change nothing yet. Ask which version the team's artifact repository provides, and wait for the answer.
- **An upgrade changes only the version that was asked for.** Don't add, remove or swap other dependencies alongside it. If you think the new version needs another change, say what and why, and ask.
- **When a task needs a new library, stop and ask.** Say which library, what for, and ask which version the team's artifact repository provides. Suggest a way to do the task without it, if there is one.
- Pin versions exactly. No version ranges, no `LATEST` or `RELEASE`, and no `^` or `~` on entries you add.
- Don't change the Java or Node version, compiler options or plugin configuration as a side effect of another task.
- `package-lock.json` is never edited by hand: it changes only through `npm install` for an approved change.
- After a change the user asked for, show the diff of the build file and say how to check it: `npm run test:api` for the pom, `npm run ui:install && npm run test:ui` for the Playwright project, `npm ci && npm run check` for the root.
