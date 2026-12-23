package com.acme.qa.toolshop;

/**
 * Where the tests point. Nothing environment-specific lives in test code: the base URL comes from the
 * TOOLSHOP_API_URL environment variable (or the toolshop.apiUrl system property), and defaults to the
 * public practice instance.
 */
public final class ToolshopConfig {

    private static final String DEFAULT_API_URL = "https://api.practicesoftwaretesting.com";

    private ToolshopConfig() {
    }

    public static String apiBaseUrl() {
        String fromProperty = System.getProperty("toolshop.apiUrl");
        if (fromProperty != null && !fromProperty.isBlank()) {
            return fromProperty;
        }
        String fromEnv = System.getenv("TOOLSHOP_API_URL");
        return fromEnv != null && !fromEnv.isBlank() ? fromEnv : DEFAULT_API_URL;
    }
}
