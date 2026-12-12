"use client"

import * as React from "react"
import { ChevronDown, ChevronUp } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useIsMobile } from "@/hooks/useMediaQuery"
import {
  STATUS_META,
  formatDayName,
  formatLongDate,
  formatTimeRange,
} from "@/lib/clinic-data"
import { MOBILE_CARD } from "@/lib/responsive"
import { cn } from "@/lib/utils"
import type { Appointment } from "@/types/clinic"

/** Citas visibles antes de pulsar "Ver todas". */
const INITIAL_VISIBLE = 5

export type AppointmentHistoryProps = {
  /** Citas anteriores del paciente, de la más reciente a la más antigua. */
  appointments: Appointment[]
}

/**
 * Historial de citas del expediente (solo lectura). Las citas se cambian desde
 * la agenda; el expediente se refresca solo cuando eso pasa.
 */
export function AppointmentHistory({ appointments }: AppointmentHistoryProps) {
  const [showAll, setShowAll] = React.useState(false)
  // En teléfono las filas se vuelven tarjetas, como en los tratamientos.
  const isMobile = useIsMobile()

  const total = appointments.length
  const visible = showAll ? appointments : appointments.slice(0, INITIAL_VISIBLE)
  const hiddenCount = total - INITIAL_VISIBLE

  return (
    <Card className={cn("border-border/70", MOBILE_CARD)}>
      <CardHeader>
        <CardTitle className="text-base">Historial de citas</CardTitle>
        <CardDescription>
          {total === 0
            ? "Citas a las que el paciente ya fue agendado."
            : total === 1
              ? "1 cita anterior."
              : `${total} citas anteriores, de la más reciente a la más antigua.`}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {total === 0 ? (
          <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
            Este paciente aún no tiene citas anteriores.
          </p>
        ) : isMobile ? (
          <div className="flex flex-col gap-3">
            {visible.map((appointment) => (
              <div
                key={appointment.id}
                className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-muted/20 p-3 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium capitalize text-foreground">
                      {formatDayName(appointment.date)}
                    </p>
                    <p className="text-muted-foreground">
                      {formatLongDate(appointment.date)}
                    </p>
                  </div>
                  <StatusBadge appointment={appointment} />
                </div>
                <p className="tabular-nums text-foreground">
                  {formatTimeRange(appointment.time, appointment.endTime)} h
                </p>
                <p className="wrap-break-word text-muted-foreground">
                  {appointment.motivo || "Sin motivo"}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border/70">
            <Table className="min-w-[560px]">
              <TableHeader>
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead className="w-56">Fecha</TableHead>
                  <TableHead className="w-36">Horario</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead className="w-32 text-right">Estatus</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((appointment) => (
                  <TableRow key={appointment.id}>
                    <TableCell className="whitespace-nowrap">
                      <span className="capitalize text-foreground">
                        {formatDayName(appointment.date)}
                      </span>
                      <span className="text-muted-foreground">
                        {", "}
                        {formatLongDate(appointment.date)}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {formatTimeRange(appointment.time, appointment.endTime)} h
                    </TableCell>
                    <TableCell className="whitespace-normal wrap-break-word">
                      {appointment.motivo || (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <StatusBadge appointment={appointment} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {hiddenCount > 0 && (
          <div className="mt-3 flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAll((value) => !value)}
              className="max-sm:w-full"
            >
              {showAll ? (
                <ChevronUp data-icon="inline-start" />
              ) : (
                <ChevronDown data-icon="inline-start" />
              )}
              {showAll ? "Ver menos" : `Ver todas (${total})`}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function StatusBadge({ appointment }: { appointment: Appointment }) {
  const meta = STATUS_META[appointment.status]
  return <Badge className={meta.className}>{meta.label}</Badge>
}
