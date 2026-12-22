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
        versionCode = 13
        versionName = "1.0.12"
    }

    // Release credentials are optional while configuring debug builds.
    // The release workflow supplies all four values; never commit signing material.
    signingConfigs {
        create("release") {
            System.getenv("ICHU_RELEASE_STORE_FILE")
                ?.takeIf { it.isNotBlank() }
                ?.let { storeFile = file(it) }
            System.getenv("ICHU_RELEASE_STORE_PASSWORD")
                ?.takeIf { it.isNotBlank() }
                ?.let { storePassword = it }
            System.getenv("ICHU_RELEASE_KEY_ALIAS")
                ?.takeIf { it.isNotBlank() }
                ?.let { keyAlias = it }
            System.getenv("ICHU_RELEASE_KEY_PASSWORD")
                ?.takeIf { it.isNotBlank() }
                ?.let { keyPassword = it }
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
