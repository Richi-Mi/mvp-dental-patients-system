"use client"

import * as React from "react"
import { Link } from "react-router"
import {
  CalendarCheck2,
  CalendarDays,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  FunnelX,
  Loader2,
  Pencil,
  Plus,
  Search,
  Stethoscope,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { isNetworkError } from "@/api/client"
import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { DatePicker } from "@/components/custom/calendar"
import { ConfirmDialog } from "@/components/custom/confirm-dialog"
import { NewAppointmentDialog } from "@/components/custom/new-appointment-dialog"
import { SyncButton } from "@/components/custom/sync-button"
import { useAgenda, type AgendaDay } from "@/hooks/useAgenda"
import { useWorkingHours } from "@/hooks/useAjustes"
import { useIsMobile } from "@/hooks/useMediaQuery"
import { useNewAppointmentDialog } from "@/hooks/useNewAppointmentDialog"
import {
  APPOINTMENT_STATUSES,
  STATUS_META,
  agendaHours,
  closedDaysLabel,
  dayOfMonth,
  defaultEndTime,
  formatCompactDate,
  formatLongDate,
  formatTimeRange,
  formatWeekRange,
  formatWorkingHours,
  hourLabel,
  layoutDay,
  nextOpenDay,
  shiftOpenDay,
  shortDayName,
  todayISO,
  type DayLayout,
} from "@/lib/clinic-data"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/store/ui.store"
import type {
  Appointment,
  AppointmentStatus,
  Usuario,
  WorkingHours,
} from "@/types/clinic"

const fieldControl =
  "flex h-9 w-full cursor-pointer rounded-lg border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:text-base"

/**
 * ¿El foco está donde Shift + flechas ya tiene un uso propio (seleccionar
 * texto en un campo, recorrer un selector o un diálogo)? Ahí no se roba la
 * tecla para los atajos de la agenda.
 */
function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.closest(
      'input, textarea, select, [role="listbox"], [role="menu"], [role="dialog"]',
    ) !== null
  )
}

export function AgendaView() {
  const {
    weekDays,
    outOfWeek,
    appointments,
    year,
    week,
    search,
    setSearch,
    goToPreviousWeek,
    goToNextWeek,
    goToCurrentWeek,
    isCurrentWeek,
    dayParam,
    selectedDay,
    selectDay,
    clearFilters,
    isLoading,
    isFetching,
    error,
    deleteAppointment,
    isDeleting,
    updateAppointment,
    updateError,
    isAsistente,
    medicos,
    medicoActivo,
    medicoEmail,
    setMedico,
    isLoadingMedicos,
    medicosError,
    setDayInactive,
    isUpdatingDay,
  } = useAgenda()

  // El input es un borrador: la búsqueda solo se aplica al enviar el formulario
  // (Enter o el botón "Buscar"), no en cada tecla. Si `?term=` cambia por otra
  // vía (atrás/adelante del navegador) el borrador se alinea con la URL.
  const [term, setTerm] = React.useState(search)
  const [syncedSearch, setSyncedSearch] = React.useState(search)
  if (search !== syncedSearch) {
    setSyncedSearch(search)
    setTerm(search)
  }

  // En teléfono se ve un solo día (`?day=`) y las flechas avanzan de día en
  // día; al cruzar a otra semana también cambian `?year=&week=`.
  const isMobile = useIsMobile()
  // Las filas del horario son las del usuario con sesión (Ajustes).
  const hours = useWorkingHours()

  const goToPrevious =
    isMobile && selectedDay
      ? () => selectDay(shiftOpenDay(selectedDay.date, -1))
      : goToPreviousWeek
  const goToNext =
    isMobile && selectedDay
      ? () => selectDay(shiftOpenDay(selectedDay.date, 1))
      : goToNextWeek
  const goToCurrent = isMobile
    ? () => selectDay(nextOpenDay(todayISO()))
    : goToCurrentWeek

  // Atajos: Shift + ←/→ cambian de semana y Shift + ↑ abre "Nueva cita".
  // `useEffectEvent` lee siempre los handlers actuales sin re-suscribir el
  // listener en cada render.
  const newAppointment = useNewAppointmentDialog()
  const onShortcut = React.useEffectEvent((e: KeyboardEvent) => {
    if (!e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.defaultPrevented || newAppointment.open) return
    if (isInteractiveTarget(e.target)) return

    if (e.key === "ArrowLeft") goToPreviousWeek()
    else if (e.key === "ArrowRight") goToNextWeek()
    else if (e.key === "ArrowUp" && !e.repeat) newAppointment.setOpen(true)
    else return
    e.preventDefault()
  })

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => onShortcut(e)
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  // El día elegido solo filtra en teléfono; en escritorio no se ve.
  const hasFilters =
    search !== "" ||
    !isCurrentWeek ||
    (isMobile && dayParam !== null && dayParam !== todayISO())

  const changeStatus = React.useCallback(
    (id: string, status: AppointmentStatus) =>
      updateAppointment({ id, input: { status } }),
    [updateAppointment],
  )

  // Hueco libre de la cuadrícula -> diálogo de nueva cita con ese día y esa
  // hora ya puestos (y una hora de duración, que se puede cambiar). El
  // borrador vive en `ui.store`, así que basta dejarlo listo antes de abrir
  // (`?cita=nueva`).
  const setDraft = useUiStore((s) => s.setAppointmentDraft)
  const scheduleAt = (date: string, hour: number) => {
    const time = hourLabel(hour)
    setDraft({ date, time, endTime: defaultEndTime(time) })
    newAppointment.setOpen(true)
  }

  // Menú del encabezado de cada día (clic derecho o pulsación larga). El día
  // cambia de color en cuanto se elige; si el servidor falla, vuelve atrás.
  const changeDayStatus = async (date: string, inactive: boolean) => {
    try {
      await setDayInactive(date, inactive)
      toast.success(
        inactive
          ? `El ${formatLongDate(date)} quedó marcado como día inactivo.`
          : `El ${formatLongDate(date)} vuelve a estar activo.`,
      )
    } catch (err) {
      toast.error(
        isNetworkError(err)
          ? "Sin conexión: los días inactivos solo se pueden cambiar con internet."
          : err instanceof Error
            ? err.message
            : "No se pudo cambiar el día.",
      )
    }
  }
  const dayMenu: DayMenuActions = {
    onSetInactive: changeDayStatus,
    isSavingDay: isUpdatingDay,
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Agenda
          </h1>
          <p className="text-sm text-muted-foreground">
            {isAsistente && medicoActivo
              ? `Citas ${isMobile ? "del día" : "de la semana"} de ${medicoActivo.nombre}.`
              : `Citas ${isMobile ? "del día" : "de la semana"}.`}
            {closedDaysLabel() && ` El consultorio no atiende ${closedDaysLabel()}.`}
          </p>
        </div>
        <div className="flex items-center gap-2 max-sm:justify-end">
          <SyncButton />
          <NewAppointmentDialog />
        </div>
      </div>

      {isAsistente && (
        <MedicoPicker
          medicos={medicos}
          value={medicoEmail}
          onChange={setMedico}
          isLoading={isLoadingMedicos}
          error={medicosError}
        />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form
          role="search"
          className="flex w-full max-w-md items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setSearch(term)
          }}
        >
          <InputGroup className="flex-1">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              placeholder="Buscar por paciente o motivo..."
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              aria-label="Buscar cita"
            />
          </InputGroup>
          <Button type="submit" variant="outline" className="max-sm:min-w-11">
            <Search />
            <span className="max-sm:sr-only">Buscar</span>
          </Button>
          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setTerm("")
                clearFilters()
              }}
              className="max-sm:min-w-11"
              title={
                isMobile
                  ? "Quitar la búsqueda y volver a hoy"
                  : "Quitar la búsqueda y volver a la semana actual"
              }
            >
              <FunnelX />
              {/* En teléfono solo cabe el icono junto al buscador. */}
              <span className="max-sm:sr-only">Limpiar</span>
            </Button>
          )}
        </form>

        <div className="flex items-center justify-between gap-1 sm:justify-start">
          <Button
            variant="outline"
            size="icon"
            onClick={goToPrevious}
            aria-label={isMobile ? "Día anterior" : "Semana anterior"}
            title={isMobile ? undefined : "Semana anterior (Shift + ←)"}
            aria-keyshortcuts={isMobile ? undefined : "Shift+ArrowLeft"}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={goToCurrent}
            className="min-w-0 flex-1 sm:min-w-56 sm:flex-none"
            title={isMobile ? "Ir a hoy" : "Ir a la semana actual"}
          >
            {/* En teléfono la fecha va corta: comparte la fila con tres botones. */}
            <span className="truncate">
              {isMobile && selectedDay
                ? `${shortDayName(selectedDay.date)}, ${formatCompactDate(selectedDay.date)}`
                : formatWeekRange(year, week)}
            </span>
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={goToNext}
            aria-label={isMobile ? "Día siguiente" : "Semana siguiente"}
            title={isMobile ? undefined : "Semana siguiente (Shift + →)"}
            aria-keyshortcuts={isMobile ? undefined : "Shift+ArrowRight"}
          >
            <ChevronRight />
          </Button>
          {/* Saltar a cualquier día. Los inactivos también se pueden elegir:
              aquí solo se consulta la agenda, y conservan sus citas. */}
          {isMobile && selectedDay && (
            <DatePicker
              value={selectedDay.date}
              onChange={selectDay}
              align="end"
              trigger={
                <Button variant="outline" size="icon" aria-label="Elegir día">
                  <CalendarDays />
                </Button>
              }
            />
          )}
        </div>
      </div>

      {error && (
        <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error instanceof Error
            ? error.message
            : "No se pudieron cargar las citas."}
        </p>
      )}

      {updateError && (
        <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {updateError instanceof Error
            ? updateError.message
            : "No se pudo actualizar el estatus de la cita."}
        </p>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Cargando citas...
        </div>
      ) : (
        <div
          className={cn(
            "rounded-xl border border-border/70 transition-opacity",
            isFetching && "opacity-60",
          )}
        >
          {isMobile && selectedDay ? (
            <DaySchedule
              day={selectedDay}
              hours={hours}
              dayMenu={dayMenu}
              isDeleting={isDeleting}
              onEdit={newAppointment.editAppointment}
              onDelete={deleteAppointment}
              onStatusChange={changeStatus}
              onSchedule={scheduleAt}
            />
          ) : (
            <WeekSchedule
              days={weekDays}
              hours={hours}
              dayMenu={dayMenu}
              isDeleting={isDeleting}
              onEdit={newAppointment.editAppointment}
              onDelete={deleteAppointment}
              onStatusChange={changeStatus}
              onSchedule={scheduleAt}
            />
          )}
        </div>
      )}

      {!isLoading && appointments.length === 0 && (
        // Un solo texto (no tres nodos): si el navegador traduce la página y
        // reescribe el DOM, React no tiene que insertar ni quitar un nodo suelto
        // cada vez que cambia la búsqueda.
        <p className="text-center text-sm text-muted-foreground">
          {`No hay citas para esta semana${search.trim() ? ` que coincidan con “${search.trim()}”` : ""}.`}
        </p>
      )}

      {outOfWeek.length > 0 && (
        <div className="rounded-lg border border-dashed border-border/70 px-4 py-3 text-sm">
          <p className="mb-2 font-medium text-foreground">
            Citas fuera de los días mostrados
          </p>
          <p className="mb-2 text-xs text-muted-foreground">
            Agendadas en días sin atención{closedDaysLabel() && ` (${closedDaysLabel()})`}{" "}
            o en otra semana.
          </p>
          <ul className="flex flex-col gap-1 text-muted-foreground">
            {outOfWeek.map((appt) => (
              <li key={appt.id}>
                {formatLongDate(appt.date)} ·{" "}
                {formatTimeRange(appt.time, appt.endTime)} h ·{" "}
                <PatientLink appointment={appt} /> — {appt.motivo}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

type AppointmentActions = {
  isDeleting: boolean
  /** Sin `onEdit`, `onDelete` ni `onStatusChange` las tarjetas son de solo lectura. */
  onEdit?: (id: string) => void
  onDelete?: (id: string) => Promise<unknown>
  onStatusChange?: (id: string, status: AppointmentStatus) => Promise<unknown>
}

/**
 * Acciones de la tarjeta: discretas en escritorio (aparecen al pasar el
 * puntero) y siempre visibles donde no hay hover.
 */
const CARD_ACTION =
  "flex items-center gap-1 text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 disabled:opacity-50 max-lg:touch-hitbox max-lg:opacity-100 max-lg:disabled:opacity-50 max-sm:text-sm"

/** Menú del encabezado de un día: marcarlo como inactivo o volver a activarlo. */
type DayMenuActions = {
  onSetInactive: (date: string, inactive: boolean) => void
  /** Se está guardando un cambio de día: el menú se deshabilita mientras tanto. */
  isSavingDay: boolean
}

/** Nombre accesible del botón "+" de una hora libre. */
const scheduleLabel = (date: string, hour: number) =>
  `Agendar cita el ${formatLongDate(date)} a las ${hourLabel(hour)}`

/** Etiqueta de la fila de las citas que caen fuera del horario de atención. */
const OUT_OF_HOURS_LABEL = "Fuera"
const outOfHoursTitle = (hours: WorkingHours) =>
  `Citas fuera del horario de atención (${formatWorkingHours(hours)})`

/**
 * Horario semanal en CSS Grid: una fila por hora de atención y una columna por
 * día abierto. Cada cita abarca las filas que dura (ver `layoutDay`): las que
 * empiezan en la misma hora se apilan en un bloque y las que se enciman con
 * otra van en carriles, una junto a la otra. Las horas que no ocupa ninguna
 * cita son botones para agendar ahí.
 *
 * Es la vista de tablet y escritorio; en teléfono se cambia por `DaySchedule`,
 * que muestra el mismo horario de un solo día en una columna.
 */
function WeekSchedule({
  days,
  hours,
  dayMenu,
  onSchedule,
  ...actions
}: AppointmentActions & {
  days: AgendaDay[]
  hours: WorkingHours
  dayMenu: DayMenuActions
  /** Agenda una cita nueva en una hora libre de la cuadrícula. */
  onSchedule: (date: string, hour: number) => void
}) {
  const columns = days.map((day) => ({ day, ...layoutDay(day.items, hours) }))
  const hasOutOfHours = columns.some((column) => column.outOfHours.length > 0)
  const rows = agendaHours(hours)
  const outOfHoursLabel = outOfHoursTitle(hours)
  // Filas bajo el encabezado de los días: una por hora y, si hace falta, la de
  // las citas fuera de horario.
  const bodyRows = rows.length + (hasOutOfHours ? 1 : 0)
  // Cada día es tan ancho como sus carriles: si hay citas encimadas, cada una
  // conserva el ancho de una columna normal en vez de quedar ilegible.
  const dayWidths = columns.map(({ lanes }) => `minmax(0, ${lanes}fr)`).join(" ")

  return (
    <div className="relative w-full overflow-x-auto rounded-[inherit]">
      <p id="agenda-semana-descripcion" className="sr-only">
        Las filas son las horas de atención (de {formatWorkingHours(hours)}) y
        las columnas los días que abre el consultorio. Cada cita abarca las
        horas que dura.
      </p>

      <div
        role="group"
        aria-label="Horario de la semana"
        aria-describedby="agenda-semana-descripcion"
        className="grid min-w-224"
        style={{
          gridTemplateColumns: `4rem ${dayWidths}`,
          gridTemplateRows: `auto repeat(${bodyRows}, minmax(4rem, auto))`,
        }}
      >
        <StickyCell gridRow={1} className="z-20 border-b" />

        {rows.map((hour, row) => (
          <StickyCell
            key={hour}
            gridRow={row + 2}
            className={cn(row < bodyRows - 1 && "border-b")}
          >
            {hourLabel(hour)}
          </StickyCell>
        ))}

        {/* Solo aparece si hay citas que no caben en ninguna hora del horario. */}
        {hasOutOfHours && (
          <StickyCell gridRow={bodyRows + 1} title={outOfHoursLabel}>
            {OUT_OF_HOURS_LABEL}
          </StickyCell>
        )}

        {columns.map((column, index) => (
          <DayColumn
            key={column.day.date}
            {...column}
            gridColumn={index + 2}
            bodyRows={bodyRows}
            showOutOfHours={hasOutOfHours}
            outOfHoursLabel={outOfHoursLabel}
            dayMenu={dayMenu}
            onSchedule={(hour) => onSchedule(column.day.date, hour)}
            {...actions}
          />
        ))}
      </div>
    </div>
  )
}

/**
 * Celda de la columna de horas, fija a la izquierda al desplazar en tablet.
 * El fondo es opaco para tapar lo que pasa por debajo; el tono va encima.
 * Las horas se ocultan a los lectores de pantalla: cada botón y cada cita ya
 * dicen su hora.
 */
function StickyCell({
  gridRow,
  title,
  className,
  children,
}: {
  gridRow: number
  title?: string
  className?: string
  children?: React.ReactNode
}) {
  return (
    <div
      aria-hidden
      title={title}
      className={cn(
        "sticky left-0 z-10 border-r border-border/70 bg-background",
        className,
      )}
      style={{ gridRow, gridColumn: 1 }}
    >
      <div className="size-full bg-muted/40 px-2 py-2 text-xs font-medium tabular-nums whitespace-nowrap text-muted-foreground">
        {children}
      </div>
    </div>
  )
}

/**
 * Columna de un día: su encabezado, una celda por hora y, encima, los bloques
 * de citas en las filas que abarcan. Usa las filas de la cuadrícula
 * (`subgrid`), así que las horas quedan alineadas en toda la semana, y sus
 * propias columnas son los carriles del día.
 */
function DayColumn({
  day,
  slots,
  blocks,
  lanes,
  busy,
  outOfHours,
  gridColumn,
  bodyRows,
  showOutOfHours,
  outOfHoursLabel,
  dayMenu,
  onSchedule,
  ...actions
}: AppointmentActions &
  Pick<DayLayout, "slots" | "blocks" | "lanes" | "busy" | "outOfHours"> & {
    day: AgendaDay
    gridColumn: number
    bodyRows: number
    showOutOfHours: boolean
    outOfHoursLabel: string
    dayMenu: DayMenuActions
    onSchedule: (hour: number) => void
  }) {
  const headingId = React.useId()

  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className={cn(
        "grid grid-rows-subgrid border-r border-border/70 last:border-r-0",
        dayTint(day),
      )}
      style={{
        gridRow: `1 / span ${bodyRows + 1}`,
        gridColumn,
        gridTemplateColumns: `repeat(${lanes}, minmax(0, 1fr))`,
      }}
    >
      <DayHeader
        id={headingId}
        day={day}
        {...dayMenu}
        className="col-span-full border-b border-border/70 px-3 py-2.5"
        style={{ gridRow: 1 }}
      />

      {slots.map(({ hour }, row) => (
        <div
          key={hour}
          className={cn(
            "col-span-full p-1.5",
            row < bodyRows - 1 && "border-b border-border/70",
          )}
          style={{ gridRow: row + 2 }}
        >
          {!busy[row] && !day.isInactive && (
            // Una hora libre agenda ahí (en un día inactivo no se agenda).
            // Se esconde por debajo de `lg`: sin hover, una zona invisible
            // que abre un diálogo se toca sin querer; en tablet está el botón
            // "Nueva cita" y en teléfono, los botones de `DaySchedule`.
            <button
              type="button"
              onClick={() => onSchedule(hour)}
              aria-label={scheduleLabel(day.date, hour)}
              className="flex size-full min-h-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-primary/5 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-lg:hidden"
            >
              <Plus className="size-4" />
            </button>
          )}
        </div>
      ))}

      {blocks.map((block) => (
        <div
          key={block.hour}
          className="flex flex-col gap-1.5 p-1.5"
          style={{
            gridRow: `${block.row + 2} / span ${block.rowSpan}`,
            gridColumn: `${block.lane + 1} / span ${block.laneSpan}`,
          }}
        >
          {block.items.map((appt) => (
            <AppointmentCard
              key={appt.id}
              appointment={appt}
              className="grow"
              {...actions}
            />
          ))}
        </div>
      ))}

      {showOutOfHours && (
        <div
          role={outOfHours.length > 0 ? "group" : undefined}
          aria-label={outOfHours.length > 0 ? outOfHoursLabel : undefined}
          className="col-span-full flex flex-col gap-1.5 p-1.5"
          style={{ gridRow: bodyRows + 1 }}
        >
          {outOfHours.map((appt) => (
            <AppointmentCard key={appt.id} appointment={appt} {...actions} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Fondo de todo el día: rojo si está inactivo (aunque sea hoy), azul si es hoy. */
function dayTint(day: AgendaDay): string | false {
  if (day.isInactive) return "bg-destructive/5"
  return day.isToday && "bg-primary/5"
}

/**
 * Encabezado de un día (nombre y número). Con clic derecho, o dejándolo
 * presionado en pantallas táctiles, abre un menú para marcar el día como
 * inactivo o volver a activarlo. Un día inactivo se pinta de rojo y lo dice
 * con texto ("Inactivo"), no solo con el color.
 */
function DayHeader({
  day,
  id,
  className,
  style,
  onSetInactive,
  isSavingDay,
}: DayMenuActions & {
  day: AgendaDay
  id?: string
  className?: string
  style?: React.CSSProperties
}) {
  const { isInactive, isToday } = day

  return (
    <ContextMenu>
      <ContextMenuTrigger
        id={id}
        aria-current={isToday ? "date" : undefined}
        title={`Clic derecho para marcar el día como ${isInactive ? "activo" : "inactivo"}`}
        className={cn(
          "flex flex-col items-center justify-center gap-0.5",
          isInactive
            ? "bg-destructive/10"
            : isToday
              ? "bg-primary/10"
              : "bg-muted/40",
          className,
        )}
        style={style}
      >
        <span
          className={cn(
            "text-xs font-medium uppercase tracking-wide",
            isInactive
              ? "text-destructive"
              : isToday
                ? "text-primary"
                : "text-muted-foreground",
          )}
        >
          {shortDayName(day.date)}
        </span>
        <span
          className={cn(
            "flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
            isToday
              ? isInactive
                ? "bg-destructive text-white"
                : "bg-primary text-primary-foreground"
              : isInactive
                ? "text-destructive"
                : "text-foreground",
          )}
        >
          {dayOfMonth(day.date)}
        </span>
        {isInactive && (
          <span className="text-[10px] font-semibold uppercase tracking-wide text-destructive max-sm:text-xs">
            Inactivo
          </span>
        )}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem
          disabled={isSavingDay}
          onClick={() => onSetInactive(day.date, !isInactive)}
          className="max-lg:min-h-11 max-sm:text-base"
        >
          {isInactive ? <CalendarCheck2 /> : <CalendarX2 />}
          {isInactive ? "Marcar como activo" : "Marcar como inactivo"}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

/**
 * Mismo horario en teléfono: un solo día (`?day=`) en una columna, con la hora
 * a la izquierda de cada bloque sin citas (las tarjetas ya dicen la suya). Las
 * horas libres son botones "+" para agendar ahí, siempre visibles porque no hay
 * hover; las que siguen ocupadas por una cita que empezó antes, o son de un día
 * inactivo, lo dicen con texto.
 */
function DaySchedule({
  day,
  hours,
  dayMenu,
  onSchedule,
  ...actions
}: AppointmentActions & {
  day: AgendaDay
  hours: WorkingHours
  dayMenu: DayMenuActions
  /** Agenda una cita nueva en una hora libre del día. */
  onSchedule: (date: string, hour: number) => void
}) {
  const { slots, busy, outOfHours } = layoutDay(day.items, hours)

  return (
    <div
      className={cn(
        "flex flex-col divide-y divide-border/70 rounded-xl",
        dayTint(day),
      )}
    >
      {/* El mismo encabezado que en escritorio: aquí se deja presionado para
          marcar el día como inactivo. */}
      <DayHeader
        day={day}
        {...dayMenu}
        className="rounded-t-[inherit] px-3 py-2"
      />

      {slots.map((slot, row) => (
        <HourBlock
          key={slot.hour}
          label={hourLabel(slot.hour)}
          items={slot.items}
          hideLabel={slot.items.length > 0}
          busy={busy[row]}
          inactive={day.isInactive}
          scheduleLabel={scheduleLabel(day.date, slot.hour)}
          onSchedule={() => onSchedule(day.date, slot.hour)}
          {...actions}
        />
      ))}

      {outOfHours.length > 0 && (
        <HourBlock
          label={OUT_OF_HOURS_LABEL}
          title={outOfHoursTitle(hours)}
          items={outOfHours}
          {...actions}
        />
      )}
    </div>
  )
}

/** Una hora del día en la vista de teléfono. */
function HourBlock({
  label,
  title,
  items,
  hideLabel = false,
  busy = false,
  inactive = false,
  scheduleLabel,
  onSchedule,
  ...actions
}: AppointmentActions & {
  label: string
  title?: string
  items: Appointment[]
  /**
   * Con citas, la hora ya va en cada tarjeta: la de la izquierda se deja solo
   * para lectores de pantalla y la tarjeta ocupa todo el ancho.
   */
  hideLabel?: boolean
  /** Sin citas propias, pero dentro de una que empezó antes. */
  busy?: boolean
  /** La hora es de un día inactivo: no está libre para agendar. */
  inactive?: boolean
  /** Nombre accesible del botón de `onSchedule`. */
  scheduleLabel?: string
  /** Agenda en esta hora; solo se ofrece si está libre. */
  onSchedule?: () => void
}) {
  return (
    <section className="flex items-stretch gap-3 px-3 py-2">
      <h2
        title={title}
        className={
          hideLabel
            ? "sr-only"
            : "w-12 shrink-0 pt-2 text-sm font-medium tabular-nums text-muted-foreground"
        }
      >
        {label}
      </h2>
      <div className="flex min-h-11 flex-1 flex-col justify-center gap-2">
        {items.length > 0 ? (
          items.map((appt) => (
            <AppointmentCard key={appt.id} appointment={appt} {...actions} />
          ))
        ) : busy || inactive ? (
          <p className="text-sm text-muted-foreground/60">
            {busy ? "Ocupado" : "Inactivo"}
          </p>
        ) : (
          <button
            type="button"
            onClick={onSchedule}
            aria-label={scheduleLabel}
            className="flex min-h-11 w-full items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:bg-primary/10 active:text-primary"
          >
            <Plus className="size-5" />
          </button>
        )}
      </div>
    </section>
  )
}

/**
 * Tarjeta de una cita: bloque del horario semanal (donde se estira a las horas
 * que dura) o del día en teléfono.
 */
function AppointmentCard({
  appointment: appt,
  className,
  isDeleting,
  onEdit,
  onDelete,
  onStatusChange,
}: AppointmentActions & { appointment: Appointment; className?: string }) {
  // Estatus elegido que se está guardando: la cabecera ya lleva su color
  // mientras tanto y, si falla, vuelve al de la cita.
  const [pendingStatus, setPendingStatus] =
    React.useState<AppointmentStatus | null>(null)
  const shownStatus = pendingStatus ?? appt.status
  const status = STATUS_META[shownStatus]

  function changeStatus(next: AppointmentStatus) {
    if (!onStatusChange || next === appt.status) return
    setPendingStatus(next)
    onStatusChange(appt.id, next)
      // El error se muestra arriba de la agenda (`updateError`).
      .catch(() => {})
      .finally(() => setPendingStatus(null))
  }

  return (
    <article
      className={cn(
        // `shrink-0`: la tarjeta recorta lo que se sale (`overflow-hidden`), así
        // que si la fila la encogiera se perderían el motivo y los botones;
        // mejor que la fila crezca.
        "group flex shrink-0 flex-col overflow-hidden rounded-lg border border-border/70 bg-card transition-shadow hover:shadow-sm",
        className,
      )}
    >
      {/* Cabecera con el color del estatus, en una sola fila: el horario va
          completo y el estatus se corta si no cabe (en un carril angosto). Es
          un contenedor para que el selector decida por el ancho de la
          tarjeta, no de la pantalla, si le cabe la flecha. */}
      <div
        className={cn(
          "@container flex items-center justify-between gap-0.5 px-2 py-1 max-sm:gap-1 max-sm:px-3 max-sm:py-2",
          status.className,
        )}
      >
        <span className="shrink-0 text-xs font-semibold tabular-nums whitespace-nowrap max-sm:text-base">
          {appt.time} horas
        </span>
        {onStatusChange ? (
          <StatusSelect
            value={shownStatus}
            saving={pendingStatus !== null}
            onChange={changeStatus}
          />
        ) : (
          <span
            title={status.label}
            className="min-w-0 truncate text-[10px] font-medium max-sm:text-xs"
          >
            {status.label}
          </span>
        )}
      </div>

      <div className="flex grow flex-col gap-1 p-2 max-sm:gap-1.5 max-sm:p-3">
        <PatientLink appointment={appt} />

        <p className="text-xs wrap-break-word text-muted-foreground max-sm:text-sm">
          {appt.motivo}
        </p>

        {(onEdit || onDelete) && (
          <div className="mt-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(appt.id)}
                aria-label={`Editar cita de ${appt.patientName || "paciente"}`}
                className={cn(CARD_ACTION, "hover:text-primary")}
              >
                <Pencil className="size-3.5 max-sm:size-4" />
                Editar
              </button>
            )}

            {onDelete && (
              <ConfirmDialog
                trigger={
                  <button
                    type="button"
                    disabled={isDeleting}
                    aria-label={`Eliminar cita de ${appt.patientName || "paciente"}`}
                    className={cn(CARD_ACTION, "hover:text-rose-600")}
                  >
                    <Trash2 className="size-3.5 max-sm:size-4" />
                    Eliminar
                  </button>
                }
                title="¿Eliminar esta cita?"
                description={`${formatLongDate(appt.date)} · ${formatTimeRange(appt.time, appt.endTime)} h${appt.patientName ? ` — ${appt.patientName}` : ""}. La acción no se puede deshacer.`}
                confirmLabel="Eliminar cita"
                successMessage="La cita se eliminó."
                cancelMessage="Se canceló la eliminación de la cita."
                onConfirm={() => onDelete(appt.id)}
              />
            )}
          </div>
        )}
      </div>
    </article>
  )
}

/**
 * Estatus en la cabecera de la tarjeta (que ya lleva su color): abre un
 * selector para cambiarlo. Es texto sin fondo propio; la flecha solo se
 * muestra si la cabecera tiene espacio para ella junto al nombre completo, y
 * si ni el nombre cabe, se corta con "…" (completo en el `title`).
 */
function StatusSelect({
  value,
  saving,
  onChange,
}: {
  value: AppointmentStatus
  /** Se está guardando `value`: muestra un indicador y bloquea el selector. */
  saving: boolean
  onChange: (status: AppointmentStatus) => void
}) {
  const meta = STATUS_META[value]

  return (
    <Select
      value={value}
      disabled={saving}
      onValueChange={(next) => {
        if (next) onChange(next)
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={`Estatus de la cita: ${meta.label}`}
        title={meta.label}
        className={cn(
          // Sin borde: en una cabecera angosta, cada píxel cuenta para que
          // quepa el nombre completo (el foco se ve con el anillo).
          "h-5 min-w-0 cursor-pointer gap-0.5 rounded-md border-0 bg-transparent px-0.5 py-0 text-[10px] font-medium text-current shadow-none hover:bg-black/5 data-[size=sm]:h-5 [&_svg]:size-3 [&_svg]:text-current",
          // La flecha (último icono) solo si cabe: ~10.5rem de cabecera.
          "[&>svg:last-child]:hidden @min-[10.5rem]:[&>svg:last-child]:block",
          "max-lg:touch-hitbox max-sm:gap-1 max-sm:px-1.5 max-sm:text-xs max-sm:data-[size=sm]:h-8 max-sm:[&_svg]:size-3.5",
        )}
      >
        {saving && <Loader2 className="animate-spin" />}
        <span className="min-w-0 truncate">{meta.label}</span>
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false}>
        {APPOINTMENT_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {STATUS_META[status].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * Selector de médico para los asistentes: define de quién es la agenda que se
 * ve y para quién se agendan las citas nuevas.
 */
function MedicoPicker({
  medicos,
  value,
  onChange,
  isLoading,
  error,
}: {
  medicos: Usuario[]
  value: string | null
  onChange: (correo: string) => void
  isLoading: boolean
  error: unknown
}) {
  if (error) {
    return (
      <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
        {error instanceof Error
          ? error.message
          : "No se pudieron cargar los médicos."}
      </p>
    )
  }

  if (!isLoading && medicos.length === 0) {
    return (
      <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
        No hay médicos activos registrados; pide a un médico que active su
        cuenta para poder agendar.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-card p-3 sm:max-w-md">
      <label
        htmlFor="agenda-medico"
        className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
      >
        <Stethoscope className="size-3.5" />
        Agenda del médico
      </label>
      <select
        id="agenda-medico"
        className={fieldControl}
        value={value ?? ""}
        disabled={isLoading}
        onChange={(e) => onChange(e.target.value)}
      >
        {isLoading && <option value="">Cargando médicos...</option>}
        {medicos.map((medico) => (
          <option key={medico.correo} value={medico.correo}>
            {medico.nombre}
          </option>
        ))}
      </select>
    </div>
  )
}

/** El nombre del paciente abre su expediente. */
function PatientLink({ appointment }: { appointment: Appointment }) {
  return (
    <Link
      to={`/pacientes/${appointment.patientId}`}
      className="text-sm font-medium wrap-break-word text-primary underline-offset-2 hover:underline max-lg:touch-hitbox max-sm:text-base"
      title={appointment.patientName || `Paciente #${appointment.patientId}`}
    >
      {appointment.patientName || `Paciente #${appointment.patientId}`}
    </Link>
  )
}
