// 재판 시험: 입장 연출이 끝난 뒤 「최후의 변론」 단추를 눌러 시트를 연다 (tribunalTable·a06Kit에서 씀)
export async function openTribunalSheetAfterEntry({ screen, waitFor, click }) {
  await waitFor(() => {
    const button = screen.queryByTestId("tribunal-presentation-open")
    if (!button) throw new Error("최후의 변론 단추 대기")
    return button
  }, { timeout: 4_000 })
  await click(screen.getByTestId("tribunal-presentation-open"))
  await waitFor(() => {
    const dialog = screen.queryByRole("dialog", { name: "재판" })
    if (!dialog) throw new Error("재판 창 대기")
    return dialog
  }, { timeout: 2_000 })
}

export async function dismissTribunalSheet({ screen, waitFor, click }) {
  const dialog = screen.queryByRole("dialog", { name: "재판" })
  if (!dialog) return
  const dismiss = screen.getByTestId("tribunal-presentation-dismiss")
  await click(dismiss)
  await waitFor(() => {
    if (screen.queryByRole("dialog", { name: "재판" })) throw new Error("재판 창 닫힘 대기")
  }, { timeout: 2_000 })
}