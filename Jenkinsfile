pipeline {
    agent {
        docker {
            image 'mcr.microsoft.com/playwright:v1.64.1-jammy'
        }
    }

    environment {
        // Placeholders: the build only needs these to exist, and the E2E tests mock the API.
        NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
        NEXT_PUBLIC_SUPABASE_ANON_KEY = 'ci-placeholder'
        SUPABASE_SERVICE_ROLE_KEY = 'ci-placeholder'
        PLAYWRIGHT_HTML_OPEN = 'never'
    }

    stages {
        stage('Installation') {
            steps {
                dir('web') {
                    sh 'npm ci'
                }
            }
        }

        stage('Build') {
            steps {
                dir('web') {
                    sh 'npm run build'
                }
            }
        }

        stage('E2E Tests') {
            steps {
                // Chromium ships with the image; keep its tag equal to the @playwright/test version.
                dir('web') {
                    sh 'npm run test:e2e -- --project=chromium --reporter=list,html'
                }
            }
            post {
                always {
                    // Archive the HTML report for viewing in Jenkins
                    publishHTML([
                        allowMissing: false,
                        alwaysLinkToLastBuild: true,
                        keepAll: true,
                        reportDir: 'web/playwright-report',
                        reportFiles: 'index.html',
                        reportName: 'Playwright E2E Report'
                    ])
                }
            }
        }
    }

    post {
        failure {
            mail to: 'dev-team@sahay.app',
                 subject: "FAILED: Sahay E2E Tests - ${env.BUILD_NUMBER}",
                 body: "Check Playwright report: ${env.BUILD_URL}playwright-report/"
        }
    }
}
