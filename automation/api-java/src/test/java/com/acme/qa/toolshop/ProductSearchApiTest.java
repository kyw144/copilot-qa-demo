package com.acme.qa.toolshop;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;

import io.restassured.http.ContentType;
import io.restassured.path.json.JsonPath;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/** Product search through the Toolshop REST API: GET /products/search?q=... */
class ProductSearchApiTest {

    @Test
    @Tag("smoke")
    @DisplayName("Searching for a product name returns only products with that name")
    void searchReturnsOnlyMatchingProducts() {
        List<String> names = search("pliers").getList("data.name", String.class);

        assertThat(names)
                .as("names of the products found for 'pliers'")
                .isNotEmpty()
                .allSatisfy(name -> assertThat(name).containsIgnoringCase("pliers"));
    }

    @Test
    @DisplayName("Searching for a term no product has returns an empty first page")
    void searchWithoutMatchesReturnsEmptyPage() {
        JsonPath page = search("zzz-no-such-tool");

        assertThat(page.getList("data")).as("products found").isEmpty();
        assertThat(page.getInt("total")).as("total number of matches").isZero();
    }

    private static JsonPath search(String query) {
        return given()
                .baseUri(ToolshopConfig.apiBaseUrl())
                .accept(ContentType.JSON)
                .queryParam("q", query)
                .when()
                .get("/products/search")
                .then()
                .statusCode(200)
                .extract()
                .jsonPath();
    }
}
