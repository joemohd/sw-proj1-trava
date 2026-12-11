export function focusFirstInvalidField(form: HTMLFormElement | null): void {
  if (!form || typeof window === "undefined") {
    return;
  }
  window.requestAnimationFrame(() => {
    const firstInvalid = form.querySelector<HTMLElement>(
      '[aria-invalid="true"], .is-invalid',
    );
    if (firstInvalid) {
      firstInvalid.focus();
    }
  });
}
