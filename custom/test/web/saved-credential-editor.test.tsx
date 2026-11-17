import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { SavedCredentialEditor } from "@custom/model-provider/saved-credential-editor";
import { SAVED_CREDENTIAL_MASK } from "@/pages/user-setting/setting-model/instance-card/saved-credential-input";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: "en",
    resources: { en: { translation: { common: { edit: "Edit" } } } },
  });
});

test("opening a saved credential blocks autofill changes without changing its mask", () => {
  const onChange = jest.fn();
  render(
    <SavedCredentialEditor
      aria-label="API token"
      value={SAVED_CREDENTIAL_MASK}
      maskedValue="sk-a******z9"
      onChange={onChange}
    />,
  );
  const input = screen.getByLabelText("API token");
  expect(input).toBeDisabled();
  expect(input).toHaveValue("sk-a******z9");
  expect(input).toHaveAttribute("autocomplete", "new-password");
  fireEvent.change(input, { target: { value: "browser-login-password" } });
  expect(onChange).not.toHaveBeenCalled();
  expect(input).toHaveValue("sk-a******z9");
});

test("explicit editing focuses the input and allows replacement and clearing", () => {
  const ref = createRef<HTMLInputElement>();
  function Form() {
    const [value, setValue] = useState(SAVED_CREDENTIAL_MASK);
    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      setValue(event.target.value);
    };
    return (
      <SavedCredentialEditor
        ref={ref}
        aria-label="API token"
        value={value}
        onChange={handleChange}
      />
    );
  }
  render(<Form />);
  fireEvent.click(screen.getByRole("button"));
  const input = screen.getByLabelText("API token");
  expect(input).toBeEnabled();
  expect(input).toHaveFocus();
  expect(ref.current).toBe(input);
  fireEvent.change(input, { target: { value: "replacement-token" } });
  const replacementInput = screen.getByLabelText("API token");
  expect(replacementInput).toHaveValue("replacement-token");
  expect(replacementInput).toHaveAttribute("type", "password");
  expect(replacementInput).toHaveFocus();
  expect(ref.current).toBe(replacementInput);
  fireEvent.change(replacementInput, { target: { value: "" } });
  expect(replacementInput).toHaveValue("");
});

test("relocks when a saved credential is reloaded", () => {
  const { rerender } = render(
    <SavedCredentialEditor aria-label="API token" value="replacement-token" />,
  );
  fireEvent.click(screen.getAllByRole("button").at(-1)!);
  expect(screen.getByLabelText("API token")).toBeEnabled();
  rerender(<SavedCredentialEditor aria-label="API token" value={SAVED_CREDENTIAL_MASK} />);
  expect(screen.getByLabelText("API token")).toBeDisabled();
});

test("cannot enable a disabled credential", () => {
  render(<SavedCredentialEditor aria-label="API token" value={SAVED_CREDENTIAL_MASK} disabled />);
  expect(screen.getByRole("button")).toBeDisabled();
  expect(screen.getByLabelText("API token")).toBeDisabled();
});
