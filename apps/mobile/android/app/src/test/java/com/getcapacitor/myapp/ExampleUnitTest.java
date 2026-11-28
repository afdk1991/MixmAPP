package com.getcapacitor.myapp;

import static org.junit.Assert.*;

import org.junit.Test;

import top.mixm.app.BuildConfig;

/**
 * 本地 JVM 单元测试：校验由 version.json / api-base.json 注入的 BuildConfig 契约。
 * 这些值一旦漂移，启动日志、版本检查与 UA 都会静默失效，因此用单测钉住。
 */
public class ExampleUnitTest {

    @Test
    public void versionName_isInjectedAndWellFormed() {
        String version = BuildConfig.VERSION_NAME;
        assertNotNull("versionName 不能为 null", version);
        assertTrue("versionName 不能为空", !version.trim().isEmpty());
        assertTrue("versionName 应为 X.Y.Z[.N] 形式，实际=" + version,
                version.matches("\\d+\\.\\d+\\.\\d+(?:-[A-Za-z]+(?:\\.\\d+)?)?"));
    }

    @Test
    public void versionCode_isPositive() {
        assertTrue("versionCode 必须为正整数", BuildConfig.VERSION_CODE > 0);
    }

    @Test
    public void apiBase_isHttpsAbsoluteUrlWithV1Suffix() {
        String base = BuildConfig.MIXMAPP_API_BASE;
        assertNotNull("API 基址不能为 null", base);
        assertTrue("API 基址必须为 https 绝对地址，实际=" + base,
                base.matches("^https://[A-Za-z0-9.-]+(?::\\d+)?/.*"));
        assertTrue("API 基址必须以 /api/v1 结尾，实际=" + base,
                base.endsWith("/api/v1"));
        assertFalse("API 基址不应以 / 结尾", base.endsWith("/"));
    }
}
