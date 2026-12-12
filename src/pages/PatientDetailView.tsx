"use client"

import * as React from "react"
import { useNavigate, useParams } from "react-router"
import {
  CalendarClock,
  ClipboardList,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Trash2,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { AppointmentHistory } from "@/components/custom/appointment-history"
import { AppointmentReminderButtons } from "@/components/custom/appointment-reminder-buttons"
import { ClinicalHistoryDialog } from "@/components/custom/clinical-history-dialog"
import { ConfirmDialog } from "@/components/custom/confirm-dialog"
import { EditPatientDialog } from "@/components/custom/edit-patient-dialog"
import { PatientPhotos } from "@/components/custom/patient-photos"
import { TreatmentsTable } from "@/components/custom/treatments-table"
import { usePatient, usePatients } from "@/hooks/usePatients"
import {
  STATUS_META,
  formatAge,
  formatDayName,
  formatLongDate,
  formatTimeRange,
} from "@/lib/clinic-data"
import { MOBILE_CARD } from "@/lib/responsive"
import { cn } from "@/lib/utils"
import { useOfflineStore } from "@/store/offline.store"

export function PatientsEmptyView() {
  return (
    // Sin la lista al lado (< lg) este aviso solo estorba debajo de ella.
    <Empty className="h-full rounded-xl border border-dashed max-lg:hidden">
      <EmptyHeader>
        <EmptyTitle>Selecciona un paciente</EmptyTitle>
        <EmptyDescription>
          Elige un expediente de la lista para ver su información y su control
          de tratamientos.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

export function PatientDetailView() {
  const params = useParams()
  const navigate = useNavigate()
  const patientId = Number(params.id)

  const {
    patient,
    treatments,
    nextAppointment,
    pastAppointments,
    isLoading,
    error,
    saveTreatments,
    isSavingTreatments,
    saveTreatmentsError,
  } = usePatient(Number.isFinite(patientId) ? patientId : undefined)
  const { deletePatient, isDeleting } = usePatients()

  // El expediente de un paciente creado sin conexión vive en la URL con su id
  // temporal (negativo); en cuanto se sincroniza y el servidor asigna el real
  // (ver `useOfflineSync`), se cambia la URL sin dejar rastro en el historial.
  const realId = useOfflineStore((s) => s.resolvedPatientIds[patientId])
  React.useEffect(() => {
    if (realId != null) navigate(`/pacientes/${realId}`, { replace: true })
  }, [realId, navigate])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Cargando expediente...
      </div>
    )
  }

  if (error || !patient) {
    return (
      <Empty className="rounded-xl border border-dashed">
        <EmptyHeader>
          <EmptyTitle>No se pudo cargar el expediente</EmptyTitle>
          <EmptyDescription>
            {error instanceof Error
              ? error.message
              : "El paciente no existe o fue dado de baja."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className={cn("border-border/70", MOBILE_CARD)}>
        <CardHeader>
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-foreground">
                {patient.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <CardTitle className="text-xl">{patient.name}</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {patient.birthDate
                    ? `${formatAge(patient.birthDate)} (${formatLongDate(patient.birthDate)})`
                    : "Edad sin registrar"}
                  {patient.gender ? ` · ${patient.gender}` : ""}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 max-sm:*:flex-1 sm:justify-end">
              <EditPatientDialog patient={patient} />
              <ClinicalHistoryDialog patient={patient} />
              <ConfirmDialog
                trigger={
                  <Button variant="outline" size="sm" disabled={isDeleting}>
                    <Trash2 data-icon="inline-start" />
                    Dar de baja
                  </Button>
                }
                title={`¿Dar de baja a ${patient.name}?`}
                description="El expediente dejará de aparecer en la lista."
                confirmLabel="Dar de baja"
                successMessage={`${patient.name} fue dado de baja.`}
                cancelMessage="Se canceló la baja del paciente."
                onConfirm={async () => {
                  await deletePatient(patient.id)
                  navigate("/pacientes", { replace: true })
                }}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <InfoRow icon={Phone} label="Teléfono" value={patient.phone} />
            <InfoRow icon={Mail} label="Correo" value={patient.email} />
            <InfoRow
              icon={MapPin}
              label="Dirección"
              value={[patient.address, patient.cp].filter(Boolean).join(", ")}
            />
            <InfoRow icon={ClipboardList} label="Notas" value={patient.notes} />
          </div>

          <Separator />

          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
              <CalendarClock className="size-4 text-primary" />
              Próxima cita
            </div>
            {nextAppointment ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg bg-primary/5 px-4 py-3 text-sm">
                  <span className="font-medium capitalize text-foreground">
                    {formatDayName(nextAppointment.date)}
                  </span>
                  <span className="text-muted-foreground">
                    {formatLongDate(nextAppointment.date)}
                  </span>
                  <span className="font-medium text-foreground">
                    {formatTimeRange(nextAppointment.time, nextAppointment.endTime)} h
                  </span>
                  <Badge className={STATUS_META[nextAppointment.status].className}>
                    {STATUS_META[nextAppointment.status].label}
                  </Badge>
                </div>
                <AppointmentReminderButtons
                  patient={patient}
                  appointment={nextAppointment}
                />
              </div>
            ) : (
              <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
                Sin citas próximas programadas.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <TreatmentsTable
        treatments={treatments}
        onSave={saveTreatments}
        isSaving={isSavingTreatments}
        saveError={saveTreatmentsError}
      />

      {/* `key`: al cambiar de paciente vuelve a mostrar solo las más recientes.
          Distinta de la de `PatientPhotos`: dos hermanos con la misma key
          hacen que React deje copias viejas en el DOM al cambiar de paciente. */}
      <AppointmentHistory
        key={`historial-${patient.id}`}
        appointments={pastAppointments}
      />

      {/* `key`: al cambiar de paciente se reinicia (visor cerrado, sin selección). */}
      <PatientPhotos key={patient.id} patientId={patient.id} />
    </div>
  )
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm wrap-break-word text-foreground">{value || "—"}</p>
      </div>
    </div>
  )
}
