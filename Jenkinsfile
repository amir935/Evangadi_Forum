// CI/CD for Evangadi Forum -> cPanel (shared hosting).
// Jenkins runs OUTSIDE cPanel and deploys over SSH/SFTP. Works on a Windows Jenkins
// (deploys with WinSCP) and on a Linux Jenkins, e.g. Docker (deploys with rsync).
// Full setup: see DEPLOY.md, part 6.
//
// What happens on every build:
//   1. Backend: install + tests          (a failing test stops the build)
//   2. Frontend: install + tests + build  (a failing test stops the build)
//   3. Frontend lint                      (reported only: marks the build UNSTABLE, never blocks)
//   4. Deploy to cPanel                   (only master, and only when DEPLOY_ENABLED = 'true')
//   5. Health check on the live API       (fails the build if the API doesn't come back)
//
// Hosting: frontend -> https://forum.fitsumhiruy.com, backend -> https://api.fitsumhiruy.com
// ✏️ Set DEPLOY_ENABLED = 'true' once the Jenkins credential "cpanel-ssh" and the server's
//    .env + database exist. Until then, builds only test and build; deploy stages are skipped.

// Run a command with sh on Linux/macOS agents and with bat (cmd.exe) on Windows agents.
def runCmd(String command) {
    if (isUnix()) {
        sh command
    } else {
        bat command
    }
}

// True when this build should deploy: deploying is switched on, and this is the deploy branch.
def shouldDeploy() {
    def branch = (env.GIT_BRANCH ?: '').replaceFirst(/^origin\//, '')
    return env.DEPLOY_ENABLED == 'true' && branch == env.DEPLOY_BRANCH
}

pipeline {
    agent any

    environment {
        // Switch deploys on ('true') once the Jenkins credential "cpanel-ssh" exists and the
        // server has its .env and database. Until then, builds only test and build.
        DEPLOY_ENABLED = 'true'
        CPANEL_HOST = 'fitsumhiruy.com'         // SSH server (same machine as cPanel)
        CPANEL_PORT = '1219'                    // this host's SSH port (not the usual 22)
        // The server's SSH host key fingerprint (WinSCP checks it, so a fake server is refused).
        CPANEL_HOSTKEY = 'ssh-ed25519 255 5rmVmyzfooBNl37DBit6SGrKjFHu75r+W9j5cIkfhCg'
        APP_DIR     = 'evangadi-api'            // Node.js app root (Setup Node.js App), in /home/fitsumh1
        WEB_DIR     = 'forum.fitsumhiruy.com'   // document root of forum.fitsumhiruy.com
        // From the top of "Setup Node.js App" after you create the app (22 = Node version chosen)
        NODE_VENV   = '/home/fitsumh1/nodevenv/evangadi-api/22/bin/activate'
        // The React build calls this backend address; the health check uses it too
        VITE_API_BASE_URL = 'https://api.fitsumhiruy.com'
        DEPLOY_BRANCH = 'master'                // only this branch is deployed
        WINSCP = 'C:\\Program Files (x86)\\WinSCP\\WinSCP.com'  // Windows Jenkins only
        CI = 'true'                             // tools run in non-interactive mode
    }

    // GitHub can't reach a laptop, so Jenkins checks GitHub every minute
    // (a light "latest commit?" request), so a merge starts a build within ~1 minute
    triggers { pollSCM('* * * * *') }

    options {
        disableConcurrentBuilds()
        timeout(time: 20, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    stages {
        stage('Checkout') {
            steps { checkout scm }
        }

        stage('Backend: install & test') {
            steps {
                dir('backend') {
                    runCmd 'node --version'
                    runCmd 'npm ci'
                    runCmd 'npm test'
                }
            }
        }

        stage('Frontend: install, test & build') {
            steps {
                dir('frontend') {
                    runCmd 'npm ci'
                    runCmd 'npm test'
                    runCmd 'npm run build'
                }
            }
            post {
                success {
                    // Download the built site from the build page if you ever need it
                    archiveArtifacts artifacts: 'frontend/dist/**', fingerprint: true
                }
            }
        }

        stage('Frontend: lint (report only)') {
            steps {
                // The project still has lint errors, so lint must not block deploys yet.
                // The build turns yellow (UNSTABLE) instead. Once lint is clean,
                // replace this whole block with: dir('frontend') { runCmd 'npm run lint' }
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    dir('frontend') { runCmd 'npm run lint' }
                }
            }
        }

        stage('Deploy to cPanel') {
            when { expression { shouldDeploy() } }
            steps {
                // Jenkins credential "cpanel-ssh": SSH Username with private key (cPanel user + key)
                withCredentials([sshUserPrivateKey(credentialsId: 'cpanel-ssh',
                                                   keyFileVariable: 'SSH_KEY',
                                                   usernameVariable: 'SSH_USER')]) {
                    script {
                        if (isUnix()) {
                            // Linux Jenkins: needs SHELL access on the host (rsync and npm run remotely).
                            // fitsumhiruy.com has SFTP only, so use the Windows path below for it.
                            sh '''
                                SSH="ssh -i $SSH_KEY -p $CPANEL_PORT -o StrictHostKeyChecking=accept-new"

                                # Website. Keep cPanel's own folders (SSL validation, cgi-bin).
                                rsync -az --delete -e "$SSH" \
                                  --exclude .well-known --exclude cgi-bin \
                                  frontend/dist/ "$SSH_USER@$CPANEL_HOST:$WEB_DIR/"

                                # Backend. Never overwrite server-only files:
                                # .env (secrets), uploads (users' PDFs), node_modules (cPanel symlink), logs.
                                rsync -az --delete -e "$SSH" \
                                  --exclude node_modules --exclude .env --exclude uploads \
                                  --exclude tmp --exclude stderr.log \
                                  --exclude src/rag/vectors.json --exclude tests \
                                  backend/ "$SSH_USER@$CPANEL_HOST:$APP_DIR/"

                                # Install packages, then restart the app
                                # (Passenger restarts when tmp/restart.txt changes).
                                $SSH "$SSH_USER@$CPANEL_HOST" \
                                  ". $NODE_VENV && cd ~/$APP_DIR && npm install --omit=dev && mkdir -p tmp && touch tmp/restart.txt"
                            '''
                        } else {
                            // Windows Jenkins + SFTP only. This host has NO shell access, so nothing can
                            // run on the server: files are uploaded with WinSCP, and the app is restarted
                            // by uploading tmp/restart.txt (Passenger restarts when that file changes).
                            // npm install can't run remotely: when package-lock.json changed, the build
                            // turns UNSTABLE and asks you to click "Run NPM Install" in cPanel.
                            powershell '''
                                $ErrorActionPreference = "Stop"
                                $ws  = $env:WORKSPACE
                                $tmp = $env:WORKSPACE_TMP
                                New-Item -ItemType Directory -Force $tmp | Out-Null
                                Remove-Item "$ws\\npm-install-needed.txt" -ErrorAction SilentlyContinue

                                # WinSCP can't read OpenSSH-format keys: convert to PuTTY format (deleted below)
                                $ppk = Join-Path $tmp "deploy.ppk"
                                & $env:WINSCP /keygen "$env:SSH_KEY" /output="$ppk" | Out-Null
                                if ($LASTEXITCODE -ne 0) { throw "Could not convert the cpanel-ssh key for WinSCP." }
                                $open = "open sftp://$($env:SSH_USER)@$($env:CPANEL_HOST):$($env:CPANEL_PORT)/ -privatekey=""$ppk"" -hostkey=""$($env:CPANEL_HOSTKEY)"""

                                function Invoke-WinScp([string]$name, [string]$commands, [switch]$AllowFail) {
                                    $file = Join-Path $tmp "$name.txt"
                                    Set-Content -Path $file -Encoding ASCII -Value "option batch abort`r`noption confirm off`r`n$open`r`n$commands`r`nexit"
                                    # Out-Host: show WinSCP's output in the build log without mixing it into the return value
                                    & $env:WINSCP /ini=nul /log="$ws\\winscp-$name.log" /script="$file" | Out-Host
                                    $code = $LASTEXITCODE
                                    Remove-Item $file -Force
                                    if ($code -ne 0 -and -not $AllowFail) { throw "WinSCP '$name' failed (exit $code). See winscp-$name.log in the workspace." }
                                    return $code
                                }

                                try {
                                    # Did the backend's dependencies change since the last deploy?
                                    $hashFile = Join-Path $tmp "deps-hash.txt"
                                    $local  = (Get-FileHash "$ws\\backend\\package-lock.json").Hash
                                    $remote = ""
                                    if ((Invoke-WinScp "get-hash" "get ""$($env:APP_DIR)/.deps-hash"" ""$hashFile""" -AllowFail) -eq 0) {
                                        $remote = (Get-Content $hashFile -Raw).Trim()
                                    }
                                    Set-Content -Path $hashFile -Encoding ASCII -Value $local

                                    # Upload. "synchronize -delete" works like rsync --delete; files matched by
                                    # the "|" exclusions are never uploaded or deleted (server-only files).
                                    $touch = Join-Path $tmp "restart.txt"
                                    Set-Content -Path $touch -Encoding ASCII -Value (Get-Date -Format o)
                                    Invoke-WinScp "deploy" @"
synchronize remote -delete -filemask="|.well-known/;cgi-bin/" "$ws\\frontend\\dist" "$($env:WEB_DIR)"
synchronize remote -delete -filemask="|node_modules/;.env;uploads/;tmp/;public/;stderr.log;tests/;vectors.json;.deps-hash" "$ws\\backend" "$($env:APP_DIR)"
put -nopreservetime "$hashFile" "$($env:APP_DIR)/.deps-hash"
"@ | Out-Null
                                    # Restart the app (cPanel created tmp/ when the Node.js app was set up)
                                    Invoke-WinScp "restart" "put -nopreservetime ""$touch"" ""$($env:APP_DIR)/tmp/restart.txt""" | Out-Null

                                    if ($local -ne $remote) {
                                        Set-Content -Path "$ws\\npm-install-needed.txt" -Value "package-lock.json changed"
                                    }
                                } finally {
                                    Remove-Item $ppk -Force -ErrorAction SilentlyContinue
                                }
                            '''
                            if (fileExists('npm-install-needed.txt')) {
                                env.NPM_INSTALL_NEEDED = 'true'
                                unstable('Backend dependencies changed. In cPanel → Setup Node.js App → evangadi-api, ' +
                                         'click "Run NPM Install", then "Restart". (No shell access, so Jenkins can\'t do it.)')
                            }
                        }
                    }
                }
            }
        }

        stage('Health check') {
            // Skipped when npm install is still pending: the API can't start without its packages.
            when { expression { shouldDeploy() && env.NPM_INSTALL_NEEDED != 'true' } }
            steps {
                // Passenger starts the app on the first request, so give it up to ~1 minute.
                script {
                    if (isUnix()) {
                        sh '''
                            for i in 1 2 3 4 5 6; do
                              if curl -fsS --max-time 10 "$VITE_API_BASE_URL/health"; then
                                echo; echo "API is up."; exit 0
                              fi
                              echo "API not ready yet (try $i/6), waiting 10 s..."
                              sleep 10
                            done
                            echo "API did not answer /health. Check $APP_DIR/stderr.log in cPanel File Manager."
                            exit 1
                        '''
                    } else {
                        powershell '''
                            for ($i = 1; $i -le 6; $i++) {
                              try {
                                $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 "$env:VITE_API_BASE_URL/health"
                                Write-Output $r.Content
                                Write-Output "API is up."
                                exit 0
                              } catch {
                                Write-Output "API not ready yet (try $i/6), waiting 10 s..."
                                Start-Sleep -Seconds 10
                              }
                            }
                            throw "API did not answer /health. Check $env:APP_DIR/stderr.log in cPanel File Manager."
                        '''
                    }
                }
            }
        }
    }

    post {
        success  { echo 'All good: tested and built (and deployed, if this was master with cPanel configured).' }
        unstable { echo 'Tests passed, but lint reported problems. See the "Frontend: lint" stage.' }
        failure  { echo 'Build failed: nothing after the failing stage was deployed.' }
    }
}
