plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

android {
    namespace = "com.ichunetckd.ichuchat"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.ichunetckd.ichuchat"
        minSdk = 24
        targetSdk = 35
        versionCode = 11
        versionName = "1.0.10"
    }

    signingConfigs {
        create("release") {
            storeFile = file(requireNotNull(System.getenv("ICHU_RELEASE_STORE_FILE")) {
                "ICHU_RELEASE_STORE_FILE is missing"
            })
            storePassword = requireNotNull(System.getenv("ICHU_RELEASE_STORE_PASSWORD")) {
                "ICHU_RELEASE_STORE_PASSWORD is missing"
            }
            keyAlias = requireNotNull(System.getenv("ICHU_RELEASE_KEY_ALIAS")) {
                "ICHU_RELEASE_KEY_ALIAS is missing"
            }
            keyPassword = requireNotNull(System.getenv("ICHU_RELEASE_KEY_PASSWORD")) {
                "ICHU_RELEASE_KEY_PASSWORD is missing"
            }
        }
    }

    buildTypes {
        getByName("release") {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:35.2.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.webkit:webkit:1.14.0")
}
