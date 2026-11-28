package com.getcapacitor.myapp;

import static org.junit.Assert.*;

import android.content.Context;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * 设备端冒烟测试：钉住 applicationId / 应用名 / targetSdk / 注入配置。
 * 这些断言不需要 UI 交互，可在无界面的 CI 真机或本地模拟器上直接跑。
 */
@RunWith(AndroidJUnit4.class)
public class ExampleInstrumentedTest {

    @Test
    public void applicationId_isMixmapp() {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("top.mixm.app", appContext.getPackageName());
    }

    @Test
    public void applicationLabel_isMixmapp() {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        CharSequence label = appContext.getPackageManager()
                .getApplicationLabel(appContext.getApplicationInfo());
        assertNotNull(label);
        assertEquals("MixmAPP", label.toString());
    }

    @Test
    public void targetSdkVersion_is36() {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals(36, appContext.getApplicationInfo().targetSdkVersion);
    }

    @Test
    public void injectedConfig_isAvailableOnDevice() {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertNotNull(appContext.getAssets());
        assertTrue(top.mixm.app.BuildConfig.VERSION_NAME.length() > 0);
        assertTrue(top.mixm.app.BuildConfig.MIXMAPP_API_BASE.startsWith("https://"));
    }
}
