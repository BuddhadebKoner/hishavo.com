import { Fragment } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Drawer } from '@base-ui/react/drawer'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function ResponsiveDialog({
  open, mobile, title, description, trigger, initialFocus = true, busy = false, onClose, onClosed, children,
}) {
  const Modal = mobile ? Drawer : Dialog
  const KeyboardProvider = mobile ? Drawer.VirtualKeyboardProvider : Fragment
  const Content = mobile ? Drawer.Content : 'div'

  return (
    <Modal.Root
      open={open}
      disablePointerDismissal={busy}
      onOpenChange={(nextOpen, details) => {
        if (busy) details.cancel()
        else if (!nextOpen) onClose()
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) onClosed()
      }}
    >
      <KeyboardProvider>
        <Modal.Portal>
          <Modal.Backdrop className="fixed inset-0 z-50 bg-scrim transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
          <Modal.Viewport className={mobile ? 'fixed inset-x-0 top-0 bottom-[var(--drawer-keyboard-inset,0px)] z-50 flex items-end justify-center' : 'fixed inset-0 z-50 grid place-items-center p-4'}>
            <Modal.Popup
              className={`surface-popover flex w-full min-w-0 flex-col border bg-popover text-popover-foreground outline-none duration-200 motion-reduce:transition-none ${mobile
                ? 'max-h-[calc(100%_-_max(1rem,env(safe-area-inset-top)))] rounded-t-2xl border-b-0 [transform:translateY(var(--drawer-swipe-movement-y,0px))] transition-transform data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)] data-swiping:transition-none'
                : 'max-h-[calc(100dvh-2rem)] max-w-lg rounded-2xl transition-[scale,opacity] data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0'}`}
              initialFocus={initialFocus}
              finalFocus={() => trigger?.isConnected ? trigger : true}
            >
              <div className="shrink-0 px-4 pt-2 sm:px-5">
                {mobile && <div className="mx-auto mt-1 h-1.5 w-10 rounded-full bg-muted-foreground/35" aria-hidden="true" />}
                <div className="flex min-w-0 items-center justify-between gap-2 pb-2">
                  <Modal.Title className="text-lg font-semibold tracking-tight">{title}</Modal.Title>
                  <Modal.Close render={<Button variant="ghost" size="icon" className="size-11" type="button" />} disabled={busy} aria-label="Close">
                    <X className="size-5" aria-hidden="true" />
                  </Modal.Close>
                </div>
                {description && <Modal.Description className="pb-3 text-sm text-muted-foreground">{description}</Modal.Description>}
              </div>
              <Content className={`min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 ${mobile ? 'pb-[max(1rem,env(safe-area-inset-bottom))]' : 'pb-5'}`}>
                {children}
              </Content>
            </Modal.Popup>
          </Modal.Viewport>
        </Modal.Portal>
      </KeyboardProvider>
    </Modal.Root>
  )
}
