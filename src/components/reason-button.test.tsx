import { renderToStaticMarkup } from "react-dom/server";
import { ReasonButton } from "@/components/reason-button";

const render = (props: Parameters<typeof ReasonButton>[0]) =>
  renderToStaticMarkup(<ReasonButton {...props}>Add</ReasonButton>);

describe("ReasonButton", () => {
  it("stays reachable while a reason blocks it", () => {
    const html = render({ reason: "No one left to add.", title: "Add" });

    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toContain('disabled=""');
    expect(html).not.toContain("title=");
  });

  it("is an ordinary button without a reason", () => {
    const html = render({ reason: null, title: "Add" });

    expect(html).not.toContain("aria-disabled");
    expect(html).toContain('title="Add"');
  });

  it("is natively disabled while the action runs", () => {
    const html = render({ reason: "No one left to add.", disabled: true });

    expect(html).toContain('disabled=""');
    expect(html).not.toContain("aria-disabled");
  });
});
