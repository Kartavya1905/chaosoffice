import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Home from "@/app/page";

it("shows the brand, the tagline and an honest development status", () => {
  const text = renderToStaticMarkup(<Home />).replace(/<[^>]+>/g, "");
  expect(text).toContain("ChaosOffice");
  expect(text).toContain("Break the business. Watch AI rebuild it.");
  expect(text).toContain("In development");
  expect(text).toContain("None of this works yet");
});
