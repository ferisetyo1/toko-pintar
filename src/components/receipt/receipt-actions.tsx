'use client'

// Receipt delivery (design §13.3, architecture §9.4): browser print, an ESC/POS
// thermal printer over Web Bluetooth, and a `wa.me` link. Print is always the
// fallback; Bluetooth degrades to an inline, plain-Indonesian error.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import { Icon, type IconName } from '@/components/ui/icon'
import { IconButton } from '@/components/ui/icon-button'
import { Modal } from '@/components/ui/modal'
import {
  buildEscPos,
  lebarKertas,
  receiptText,
  waHref,
  type ReceiptSale,
  type ReceiptSettings,
} from '@/lib/receipt'

/** Common 58/80mm thermal printers: service 0x18f0, write characteristic 0x2af1. */
const SERVICE_UUID = 0x18f0
const CHARACTERISTIC_UUID = 0x2af1
const CHUNK = 100

interface BtCharacteristic {
  writeValue: (value: Uint8Array) => Promise<void>
}

interface BtServer {
  getPrimaryService: (service: number) => Promise<{
    getCharacteristic: (characteristic: number) => Promise<BtCharacteristic>
  }>
}

interface BtDevice {
  name?: string | null
  gatt?: { connect: () => Promise<BtServer>; disconnect?: () => void }
  addEventListener: (type: string, listener: () => void) => void
}

interface BtBluetooth {
  requestDevice: (options: { filters: { services: number[] }[] }) => Promise<BtDevice>
}

function bluetooth(): BtBluetooth | undefined {
  return (navigator as Navigator & { bluetooth?: BtBluetooth }).bluetooth
}

function pesanGagal(e: unknown): string {
  const nama = e && typeof e === 'object' ? (e as { name?: string }).name : ''
  if (nama === 'NotFoundError') return 'Pencarian printer dibatalkan'
  if (nama === 'NetworkError') return 'Printer tidak ditemukan'
  if (nama === 'NotSupportedError' || nama === 'SecurityError') {
    return 'Bluetooth tidak didukung browser ini'
  }
  return 'Gagal menghubungkan printer'
}

export type ReceiptActionsProps = {
  sale: ReceiptSale
  settings: ReceiptSettings
  /** `compact` is the `/transaksi/[id]` row of 28px icon buttons. */
  variant?: 'panel' | 'compact'
}

export function ReceiptActions({ sale, settings, variant = 'panel' }: ReceiptActionsProps) {
  const [btOpen, setBtOpen] = useState(false)
  // `navigator` is absent on the server: assume supported, correct on hydration.
  const btSupported = useSyncExternalStore(
    () => () => {},
    () => bluetooth() !== undefined,
    () => true,
  )
  const wa = waHref(sale.member?.telepon, receiptText(sale, settings))

  function cetak() {
    window.open(`/struk/${sale.id}?auto=1`, '_blank', 'noopener')
  }

  const tombol: {
    key: string
    label: string
    onClick: () => void
    icon: IconName
    disabled?: boolean
    title?: string
  }[] = [
    { key: 'cetak', label: 'Cetak struk', onClick: cetak, icon: 'printer' },
    {
      key: 'bluetooth',
      label: 'Bluetooth',
      onClick: () => setBtOpen(true),
      icon: 'printer',
      disabled: !btSupported,
      title: btSupported ? undefined : 'Browser tidak mendukung Bluetooth',
    },
  ]

  const sheet = btOpen ? (
    <BluetoothSheet
      onClose={() => setBtOpen(false)}
      sale={sale}
      settings={settings}
    />
  ) : null

  if (variant === 'compact') {
    return (
      <div className="flex items-center gap-1">
        {tombol.map((t) => (
          <IconButton
            key={t.key}
            icon={t.icon}
            label={t.label}
            size={28}
            variant="outline"
            onClick={t.onClick}
            disabled={t.disabled}
            title={t.title}
          />
        ))}
        <IconButton
          icon="receipt"
          label={wa ? 'Kirim WhatsApp' : 'Kirim WhatsApp (butuh member dengan nomor)'}
          size={28}
          variant="outline"
          disabled={!wa}
          onClick={() => {
            if (wa) window.open(wa, '_blank', 'noopener')
          }}
        />
        {sheet}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        {tombol.map((t) => (
          <Button
            key={t.key}
            variant="secondary"
            size="lg"
            iconLeft={<Icon name={t.icon} size={16} />}
            onClick={t.onClick}
            disabled={t.disabled}
            title={t.title}
          >
            {t.label}
          </Button>
        ))}
        {wa ? (
          <a
            href={wa}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center justify-center gap-1 rounded-sm border border-primary-soft bg-primary-soft px-3 text-sm font-medium text-primary-ink transition-colors duration-[120ms] ease-out hover:bg-surface-3"
          >
            <Icon name="receipt" size={16} />
            Kirim WA
          </a>
        ) : (
          <Button variant="secondary" size="lg" disabled title="Pilih member dengan nomor">
            Kirim WA
          </Button>
        )}
      </div>
      {!wa ? (
        <p className="text-2xs text-ink-muted">Pilih member dengan nomor untuk kirim struk</p>
      ) : null}
      {sheet}
    </div>
  )
}

function BluetoothSheet({
  onClose,
  sale,
  settings,
}: {
  onClose: () => void
  sale: ReceiptSale
  settings: ReceiptSettings
}) {
  const [nama, setNama] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'cari' | 'cetak' | null>(null)
  const charRef = useRef<BtCharacteristic | null>(null)
  const deviceRef = useRef<BtDevice | null>(null)

  // Closing the sheet must not keep the GATT link (and the printer's LED) on.
  useEffect(
    () => () => {
      deviceRef.current?.gatt?.disconnect?.()
      deviceRef.current = null
      charRef.current = null
    },
    [],
  )

  async function hubungkan() {
    const bt = bluetooth()
    if (!bt) {
      setError('Bluetooth tidak didukung browser ini')
      return
    }
    setBusy('cari')
    setError(null)
    try {
      const device = await bt.requestDevice({ filters: [{ services: [SERVICE_UUID] }] })
      const server = await device.gatt?.connect()
      if (!server) throw new Error('gatt')
      const service = await server.getPrimaryService(SERVICE_UUID)
      const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID)
      charRef.current = characteristic
      deviceRef.current = device
      setNama(device.name || 'Printer')
      device.addEventListener('gattserverdisconnected', () => {
        charRef.current = null
        setNama(null)
        setError('Printer terputus')
      })
    } catch (e) {
      setError(pesanGagal(e))
    } finally {
      setBusy(null)
    }
  }

  async function cetakSekarang() {
    const characteristic = charRef.current
    if (!characteristic) {
      setError('Hubungkan printer dulu')
      return
    }
    setBusy('cetak')
    setError(null)
    try {
      const data = buildEscPos(sale, settings, { lebar: settings.strukLebar })
      for (let offset = 0; offset < data.length; offset += CHUNK) {
        await characteristic.writeValue(data.slice(offset, offset + CHUNK))
      }
    } catch {
      setError('Gagal mengirim ke printer')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Cetak Bluetooth"
      size={400}
      submitting={busy !== null}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy !== null}>
            Tutup
          </Button>
          <Button
            variant="secondary"
            onClick={hubungkan}
            loading={busy === 'cari'}
            disabled={busy !== null}
          >
            {nama ? 'Hubungkan ulang' : 'Hubungkan printer'}
          </Button>
          <Button
            variant="primary"
            onClick={cetakSekarang}
            loading={busy === 'cetak'}
            disabled={busy !== null || !nama}
          >
            Cetak sekarang
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-ink">{nama ? `Terhubung: ${nama}` : 'Belum terhubung'}</p>
        <p className="text-xs text-ink-muted">
          {`Lebar kertas ${settings.strukLebar}mm (${lebarKertas(settings.strukLebar)} karakter).`}
        </p>
        {error ? (
          <p role="alert" className="text-xs text-danger-ink">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
