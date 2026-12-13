package com.qizhi.aiteaching

import android.app.Application

class QizhiApp : Application() {
    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    companion object {
        lateinit var instance: QizhiApp
            private set
    }
}
