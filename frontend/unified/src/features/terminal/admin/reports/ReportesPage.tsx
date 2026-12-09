import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Filter,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../../../shared/api/client';
import { useSession } from '../../../../shared/auth/SessionProvider';
import {
  agruparFilasDetalle,
  agruparTop6,
  calcularFilaTotales,
  calcularRangoComparacion,
  calcularRangoPeriodoRapido,
  CONFIG_REPORTES_AVANZADOS,
  construirFilasEnriquecidas,
  crearEstadoFiltrosInicial,
  EMPTY_WORKSPACE_CATALOGS,
  esValorFiltroActivo,
  filtrarFilasReporte,
  LISTA_REPORTES_ORDEN,
  OPCIONES_DIAS_SEMANA,
  OPCIONES_MESES,
  OPCIONES_PDF_DEFAULT,
  OPCIONES_PERIODO_RAPIDO,
  ordenarFilasReporte,
  validarRangosFiltros,
  type CoincidenciaTexto,
  type CompararCon,
  type ConfiguracionGuardadaReporte,
  type DefinicionFiltroAvanzado,
  type EstadoFiltrosReporte,
  type EtiquetaFiltroActivo,
  type FilaEnriquecida,
  type OpcionItem,
  type OpcionesPdf,
  type PeriodoRapido,
  type RangoFechas,
  type RangoHoras,
  type RangoNumerico,
  type TipoReporte,
  type TopNValor,
  type WorkspaceCatalogs,
} from './reportesConfig';
import {
  ColumnasSelectorMenu,
  DateRangeInput,
  HourRangeSelect,
  MultiSelectDropdown,
  NumberRangeInput,
  OpcionesPdfMenu,
  SearchableSelect,
} from './ControlesFiltrosReporte';
import { generarReportePdfAvanzado } from './generarReportePdf';
import { generarReporteExcel } from './generarReporteExcel';
import { ReportesGraficas } from './ReportesGraficas';

const PAGE_SIZE = 10;

type ToastMsg = { kind: 'success' | 'error' | 'warning'; text: string } | null;

function leerGuardadas(storageKey: string): ConfiguracionGuardadaReporte[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function guardarEnStorage(storageKey: string, lista: ConfiguracionGuardadaReporte[]) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(lista));
  } catch {
    // Ignorar si localStorage está bloqueado
  }
}

export const ReportesPage: React.FC = () => {
  const session = useSession();
  const actorName = session.status === 'authenticated' ? session.actor.name : 'Administrador';
  const actorId = session.status === 'authenticated' ? session.actor.id : 'anon';
  const storageKey = `cafeteria_reportes_${actorId}`;

  const [tipoReporte, setTipoReporte] = useState<TipoReporte>('ventas');
  const [catalogos, setCatalogos] = useState<WorkspaceCatalogs>(EMPTY_WORKSPACE_CATALOGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [generandoExcel, setGenerandoExcel] = useState(false);
  const [toast, setToast] = useState<ToastMsg>(null);

  const [filtros, setFiltros] = useState<EstadoFiltrosReporte>(() =>
    crearEstadoFiltrosInicial('ventas'),
  );
  const [avanzadosAbiertos, setAvanzadosAbiertos] = useState(false);
  const [gruposAbiertos, setGruposAbiertos] = useState<Record<string, boolean>>(() => {
    const first = CONFIG_REPORTES_AVANZADOS.ventas.grupos[0];
    return first ? { [first]: true } : {};
  });

  const [ordenPrincipal, setOrdenPrincipal] = useState('');
  const [ordenPrincipalDir, setOrdenPrincipalDir] = useState<'asc' | 'desc'>('asc');
  const [ordenSecundario, setOrdenSecundario] = useState('');
  const [ordenSecundarioDir, setOrdenSecundarioDir] = useState<'asc' | 'desc'>('asc');
  const [agruparPor, setAgruparPor] = useState('');
  const [topN, setTopN] = useState<TopNValor>('todos');
  const [graficaPor, setGraficaPor] = useState(
    CONFIG_REPORTES_AVANZADOS.ventas.opcionesGrafica[0]!.id,
  );
  const [columnasVisiblesIds, setColumnasVisiblesIds] = useState<string[]>(() =>
    CONFIG_REPORTES_AVANZADOS.ventas.columnas.map((c) => c.id),
  );
  const [compararCon, setCompararCon] = useState<CompararCon>('ninguno');
  const [opcionesPdf, setOpcionesPdf] = useState<OpcionesPdf>(OPCIONES_PDF_DEFAULT);
  const [pageIndex, setPageIndex] = useState(0);

  const [guardadas, setGuardadas] = useState<ConfiguracionGuardadaReporte[]>(() =>
    leerGuardadas(storageKey),
  );
  const [configSeleccionadaId, setConfigSeleccionadaId] = useState('');
  const [modalGuardarOpen, setModalGuardarOpen] = useState(false);
  const [nombreConfig, setNombreConfig] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showToast = (text: string, kind: 'success' | 'error' | 'warning' = 'success') => {
    setToast({ text, kind });
  };

  useEffect(() => {
    setGuardadas(leerGuardadas(storageKey));
  }, [storageKey]);

  const cfg = CONFIG_REPORTES_AVANZADOS[tipoReporte];

  const cargarDatos = async (manual = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ data: WorkspaceCatalogs }>('/admin/reports/workspace');
      setCatalogos(res.data);
      if (manual) showToast('Datos actualizados correctamente', 'success');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar datos para reportes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void cargarDatos(false);
  }, []);

  const resetParaTipo = (nuevoTipo: TipoReporte) => {
    const nextCfg = CONFIG_REPORTES_AVANZADOS[nuevoTipo];
    setTipoReporte(nuevoTipo);
    setFiltros(crearEstadoFiltrosInicial(nuevoTipo));
    setOrdenPrincipal('');
    setOrdenPrincipalDir('asc');
    setOrdenSecundario('');
    setOrdenSecundarioDir('asc');
    setAgruparPor('');
    setTopN('todos');
    setGraficaPor(nextCfg.opcionesGrafica[0]?.id || '');
    setColumnasVisiblesIds(nextCfg.columnas.map((c) => c.id));
    setCompararCon('ninguno');
    setPageIndex(0);
    setConfigSeleccionadaId('');
    const first = nextCfg.grupos[0];
    setGruposAbiertos(first ? { [first]: true } : {});
  };

  const filtrosDiferidos = useDeferredValue(filtros);

  useEffect(() => {
    setPageIndex(0);
  }, [
    filtrosDiferidos,
    ordenPrincipal,
    ordenPrincipalDir,
    ordenSecundario,
    ordenSecundarioDir,
    agruparPor,
    topN,
  ]);

  const filasEnriquecidas = useMemo(
    () =>
      construirFilasEnriquecidas(
        tipoReporte,
        catalogos,
        filtrosDiferidos.desde,
        filtrosDiferidos.hasta,
      ),
    [tipoReporte, catalogos, filtrosDiferidos.desde, filtrosDiferidos.hasta],
  );

  const opcionesDinamicas = useMemo<Record<string, OpcionItem[]>>(
    () => ({
      categorias: catalogos.categories.map((c) => ({ value: c.id, label: c.name })),
      cajeros: catalogos.staff.map((u) => ({ value: u.id, label: `${u.name} (${u.role})` })),
    }),
    [catalogos],
  );

  const aniosDisponibles = useMemo(() => {
    if (!cfg.tieneFecha) return [];
    const campo = filtros.campoFecha || cfg.camposFecha?.[0]?.value || '';
    const set = new Set<string>();
    filasEnriquecidas.forEach((r) => {
      const f = new Date(String(r[campo] || ''));
      if (!Number.isNaN(f.getTime())) set.add(String(f.getFullYear()));
    });
    return Array.from(set)
      .sort((a, b) => b.localeCompare(a))
      .map((y) => ({ value: y, label: y }));
  }, [cfg, filasEnriquecidas, filtros.campoFecha]);

  const erroresRangos = useMemo(
    () => validarRangosFiltros(tipoReporte, filtros),
    [tipoReporte, filtros],
  );

  const filasFiltradas = useMemo(
    () => filtrarFilasReporte(tipoReporte, filasEnriquecidas, filtrosDiferidos, erroresRangos),
    [tipoReporte, filasEnriquecidas, filtrosDiferidos, erroresRangos],
  );

  const filasOrdenadas = useMemo(
    () =>
      ordenarFilasReporte(
        filasFiltradas,
        cfg.columnas,
        ordenPrincipal,
        ordenPrincipalDir,
        ordenSecundario,
        ordenSecundarioDir,
      ),
    [
      filasFiltradas,
      cfg.columnas,
      ordenPrincipal,
      ordenPrincipalDir,
      ordenSecundario,
      ordenSecundarioDir,
    ],
  );

  const filasFinales = useMemo(() => {
    if (topN === 'todos') return filasOrdenadas;
    return filasOrdenadas.slice(0, Number(topN));
  }, [filasOrdenadas, topN]);

  const columnasVisibles = useMemo(
    () => cfg.columnas.filter((c) => columnasVisiblesIds.includes(c.id)),
    [cfg.columnas, columnasVisiblesIds],
  );

  const gruposDetalle = useMemo(
    () => agruparFilasDetalle(filasFinales, cfg, agruparPor, columnasVisibles),
    [filasFinales, cfg, agruparPor, columnasVisibles],
  );

  const filaTotales = useMemo(
    () => calcularFilaTotales(filasFinales, columnasVisibles),
    [filasFinales, columnasVisibles],
  );

  const rangoComparacion = useMemo(
    () =>
      cfg.tieneFecha
        ? calcularRangoComparacion(filtrosDiferidos.desde, filtrosDiferidos.hasta, compararCon)
        : null,
    [cfg.tieneFecha, filtrosDiferidos.desde, filtrosDiferidos.hasta, compararCon],
  );

  const indicadoresConComparacion = useMemo(() => {
    const actuales = cfg.calcularIndicadores(filasFinales);
    if (!rangoComparacion) {
      return actuales.map((ind) => ({
        ...ind,
        anteriorNumerico: undefined as number | undefined,
        anteriorTexto: undefined as string | undefined,
        variacionFraccion: undefined as number | undefined,
        variacionTexto: undefined as string | undefined,
        delta: undefined as number | undefined,
      }));
    }
    const filasCompBase = construirFilasEnriquecidas(
      tipoReporte,
      catalogos,
      rangoComparacion.desde,
      rangoComparacion.hasta,
    );
    const filtrosComp: EstadoFiltrosReporte = {
      ...filtrosDiferidos,
      desde: rangoComparacion.desde,
      hasta: rangoComparacion.hasta,
      anio: '',
      meses: [],
      diasSemana: [],
    };
    const filasComp = filtrarFilasReporte(tipoReporte, filasCompBase, filtrosComp, {});
    const anteriores = cfg.calcularIndicadores(filasComp);

    return actuales.map((act, idx) => {
      const ant = anteriores[idx];
      if (!ant) {
        return {
          ...act,
          anteriorNumerico: undefined,
          anteriorTexto: undefined,
          variacionFraccion: undefined,
          variacionTexto: undefined,
          delta: undefined,
        };
      }
      const diff = act.valorNumerico - ant.valorNumerico;
      let pctFraccion = 0;
      let pctText = '0.0%';
      if (ant.valorNumerico === 0) {
        pctFraccion = act.valorNumerico === 0 ? 0 : 1;
        pctText = act.valorNumerico === 0 ? '0.0%' : '+100%';
      } else {
        pctFraccion = diff / Math.abs(ant.valorNumerico);
        const pct = Math.round(pctFraccion * 1000) / 10;
        pctText = `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
      }
      return {
        ...act,
        anteriorNumerico: ant.valorNumerico,
        anteriorTexto: ant.valorFormateado,
        variacionFraccion: pctFraccion,
        variacionTexto: pctText,
        delta: diff,
      };
    });
  }, [cfg, filasFinales, rangoComparacion, tipoReporte, catalogos, filtrosDiferidos]);

  const graficaDef = useMemo(
    () => cfg.opcionesGrafica.find((g) => g.id === graficaPor) || cfg.opcionesGrafica[0]!,
    [cfg.opcionesGrafica, graficaPor],
  );

  const slices = useMemo(
    () => agruparTop6(graficaDef.construir(filasFinales), graficaDef.usaColoresEstado),
    [graficaDef, filasFinales],
  );

  const mostrarMontoEnDesglose =
    graficaDef.medida === 'monto' || graficaDef.medida === 'cantidad_y_monto';

  const conteoAvanzadosPorGrupo = useMemo(() => {
    const map: Record<string, number> = {};
    cfg.grupos.forEach((g) => (map[g] = 0));
    cfg.filtrosAvanzados.forEach((f) => {
      if (esValorFiltroActivo(filtros.avanzados[f.id])) {
        map[f.grupo] = (map[f.grupo] || 0) + 1;
      }
    });
    return map;
  }, [cfg, filtros.avanzados]);

  const totalAvanzadosActivos = useMemo(
    () => Object.values(conteoAvanzadosPorGrupo).reduce((a, b) => a + b, 0),
    [conteoAvanzadosPorGrupo],
  );

  const etiquetasActivas = useMemo<EtiquetaFiltroActivo[]>(() => {
    const list: EtiquetaFiltroActivo[] = [];
    if (filtros.busqueda.trim()) {
      const campoLbl = cfg.camposBusqueda.find((c) => c.value === filtros.buscarEn)?.label || 'Todos';
      list.push({
        key: 'busqueda',
        grupo: 'Búsqueda',
        etiqueta: `Búsqueda (${campoLbl})`,
        valor: filtros.busqueda.trim(),
        onRemove: () => setFiltros((p) => ({ ...p, busqueda: '' })),
      });
    }
    if (filtros.excluirTexto.trim()) {
      list.push({
        key: 'excluir',
        grupo: 'Búsqueda',
        etiqueta: 'Excluir texto',
        valor: filtros.excluirTexto.trim(),
        onRemove: () => setFiltros((p) => ({ ...p, excluirTexto: '' })),
      });
    }
    if (cfg.tieneFecha && (filtros.desde || filtros.hasta)) {
      const perLbl = OPCIONES_PERIODO_RAPIDO.find((o) => o.value === filtros.periodoRapido)?.label || '';
      list.push({
        key: 'fechas',
        grupo: 'Fechas',
        etiqueta: perLbl && filtros.periodoRapido !== 'personalizado' ? `Periodo (${perLbl})` : 'Rango de fechas',
        valor: `${filtros.desde || '…'} a ${filtros.hasta || '…'}`,
        onRemove: () => setFiltros((p) => ({ ...p, periodoRapido: '', desde: '', hasta: '' })),
      });
    }
    if (filtros.anio) {
      list.push({
        key: 'anio',
        grupo: 'Fechas',
        etiqueta: 'Año',
        valor: filtros.anio,
        onRemove: () => setFiltros((p) => ({ ...p, anio: '' })),
      });
    }
    if (filtros.meses.length > 0) {
      list.push({
        key: 'meses',
        grupo: 'Fechas',
        etiqueta: 'Mes',
        valor: filtros.meses.map((m) => OPCIONES_MESES.find((o) => o.value === m)?.label || m).join(', '),
        onRemove: () => setFiltros((p) => ({ ...p, meses: [] })),
      });
    }
    if (filtros.diasSemana.length > 0) {
      list.push({
        key: 'dias',
        grupo: 'Fechas',
        etiqueta: 'Día',
        valor: filtros.diasSemana.map((d) => OPCIONES_DIAS_SEMANA.find((o) => o.value === d)?.label || d).join(', '),
        onRemove: () => setFiltros((p) => ({ ...p, diasSemana: [] })),
      });
    }
    if (cfg.desplegablePrincipal && filtros.principal.length > 0) {
      const opts =
        cfg.desplegablePrincipal.opciones ||
        (cfg.desplegablePrincipal.opcionesKey ? opcionesDinamicas[cfg.desplegablePrincipal.opcionesKey] || [] : []);
      list.push({
        key: 'principal',
        grupo: 'Filtro principal',
        etiqueta: cfg.desplegablePrincipal.label,
        valor: filtros.principal.map((v) => opts.find((o) => o.value === v)?.label || v).join(', '),
        onRemove: () => setFiltros((p) => ({ ...p, principal: [] })),
      });
    }
    for (const f of cfg.filtrosAvanzados) {
      const val = filtros.avanzados[f.id];
      if (!esValorFiltroActivo(val)) continue;
      const opts = f.opciones || (f.opcionesKey ? opcionesDinamicas[f.opcionesKey] || [] : []);
      let valTxt = '';
      if (f.tipo === 'boolean') valTxt = val === 'si' ? 'Sí' : 'No';
      else if (f.tipo === 'number_range') {
        const r = val as RangoNumerico;
        valTxt = `${r.min || '…'} a ${r.max || '…'}`;
      } else if (f.tipo === 'date_range') {
        const r = val as RangoFechas;
        valTxt = `${r.desde || '…'} a ${r.hasta || '…'}`;
      } else if (f.tipo === 'hour_range') {
        const r = val as RangoHoras;
        valTxt = `${r.desde || '00'}:00 a ${r.hasta || '23'}:00`;
      } else if (Array.isArray(val)) {
        valTxt = (val as string[]).map((v) => opts.find((o) => o.value === v)?.label || v).join(', ');
      } else if (opts.length > 0) {
        valTxt = opts.find((o) => o.value === String(val))?.label || String(val);
      } else {
        valTxt = String(val);
      }
      list.push({
        key: `adv-${f.id}`,
        grupo: f.grupo,
        etiqueta: f.label,
        valor: valTxt,
        onRemove: () =>
          setFiltros((p) => {
            const nextAdv = { ...p.avanzados };
            delete nextAdv[f.id];
            return { ...p, avanzados: nextAdv };
          }),
      });
    }
    return list;
  }, [filtros, cfg, opcionesDinamicas]);

  const limpiarTodosFiltros = () => {
    setFiltros(crearEstadoFiltrosInicial(tipoReporte));
  };

  const pageCount = Math.max(1, Math.ceil(filasFinales.length / PAGE_SIZE));
  const paginaSegura = Math.min(pageIndex, pageCount - 1);
  const filasPagina = useMemo(() => {
    const start = paginaSegura * PAGE_SIZE;
    return filasFinales.slice(start, start + PAGE_SIZE);
  }, [filasFinales, paginaSegura]);

  const handleGuardarConfig = () => {
    const nom = nombreConfig.trim();
    if (!nom) {
      showToast('Ingrese un nombre para la configuración.', 'error');
      return;
    }
    const nueva: ConfiguracionGuardadaReporte = {
      id: `cfg-${Date.now()}`,
      nombre: nom,
      tipoReporte,
      filtros,
      ordenPrincipal,
      ordenPrincipalDir,
      ordenSecundario,
      ordenSecundarioDir,
      agruparPor,
      topN,
      graficaPor,
      columnasVisibles: columnasVisiblesIds,
      compararCon,
      opcionesPdf,
    };
    const next = [nueva, ...guardadas];
    setGuardadas(next);
    guardarEnStorage(storageKey, next);
    setConfigSeleccionadaId(nueva.id);
    setNombreConfig('');
    setModalGuardarOpen(false);
    showToast(`Configuración "${nom}" guardada`, 'success');
  };

  const handleCargarConfig = (id: string) => {
    setConfigSeleccionadaId(id);
    const found = guardadas.find((g) => g.id === id);
    if (!found) return;
    setTipoReporte(found.tipoReporte);
    setFiltros(found.filtros);
    setOrdenPrincipal(found.ordenPrincipal);
    setOrdenPrincipalDir(found.ordenPrincipalDir);
    setOrdenSecundario(found.ordenSecundario);
    setOrdenSecundarioDir(found.ordenSecundarioDir);
    setAgruparPor(found.agruparPor);
    setTopN(found.topN);
    setGraficaPor(found.graficaPor);
    setColumnasVisiblesIds(found.columnasVisibles);
    setCompararCon(found.compararCon);
    setOpcionesPdf(found.opcionesPdf);
    showToast(`Configuración "${found.nombre}" cargada`, 'success');
  };

  const handleEliminarConfig = () => {
    if (!configSeleccionadaId) return;
    const found = guardadas.find((g) => g.id === configSeleccionadaId);
    const next = guardadas.filter((g) => g.id !== configSeleccionadaId);
    setGuardadas(next);
    guardarEnStorage(storageKey, next);
    setConfigSeleccionadaId('');
    showToast(`Configuración "${found?.nombre || ''}" eliminada`, 'warning');
  };

  const buildFiltrosAgrupados = () => {
    const grpMap = new Map<string, string[]>();
    etiquetasActivas.forEach((e) => {
      const arr = grpMap.get(e.grupo) || [];
      arr.push(`${e.etiqueta}: ${e.valor}`);
      grpMap.set(e.grupo, arr);
    });
    return Array.from(grpMap.entries()).map(([grupo, items]) => ({ grupo, items }));
  };

  const handleDescargarPdf = async () => {
    if (filasFinales.length === 0 || generandoPdf) return;
    setGenerandoPdf(true);
    try {
      const partesCfg: string[] = [];
      if (ordenPrincipal) {
        const c1 = cfg.columnas.find((c) => c.id === ordenPrincipal)?.header || ordenPrincipal;
        partesCfg.push(`Orden: ${c1} (${ordenPrincipalDir})`);
      }
      if (agruparPor) {
        const gLbl = cfg.opcionesAgrupar.find((g) => g.id === agruparPor)?.label || agruparPor;
        partesCfg.push(`Agrupado por: ${gLbl}`);
      }
      if (topN !== 'todos') partesCfg.push(`Primeros ${topN}`);

      const archivo = await generarReportePdfAvanzado({
        tipoReporte,
        reporteLabel: cfg.label,
        fileSlug: cfg.fileSlug,
        graficaLabel: graficaDef.label,
        usuarioNombre: actorName,
        filtrosAgrupados: buildFiltrosAgrupados(),
        resumenConfiguracion: partesCfg.join(' · '),
        comparacionTexto: rangoComparacion?.label,
        indicadores: indicadoresConComparacion,
        slices,
        mostrarMontoEnDesglose,
        columnas: columnasVisibles,
        filasPlanas: filasFinales,
        gruposDetalle,
        totales: filaTotales,
        opcionesPdf,
      });
      showToast(`PDF descargado: ${archivo}`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al generar el PDF.', 'error');
    } finally {
      setGenerandoPdf(false);
    }
  };

  const handleDescargarExcel = async () => {
    if (filasFinales.length === 0 || generandoExcel) return;
    setGenerandoExcel(true);
    try {
      let ordenTexto = 'Por defecto';
      if (ordenPrincipal) {
        const c1 = cfg.columnas.find((c) => c.id === ordenPrincipal)?.header || ordenPrincipal;
        ordenTexto = `${c1} (${ordenPrincipalDir === 'asc' ? 'Ascendente' : 'Descendente'})`;
      }
      const agrupacionTexto = agruparPor
        ? cfg.opcionesAgrupar.find((g) => g.id === agruparPor)?.label || agruparPor
        : 'Sin agrupación';

      const archivo = await generarReporteExcel({
        reporteLabel: cfg.label,
        fileSlug: cfg.fileSlug,
        graficaLabel: graficaDef.label,
        usuarioNombre: actorName,
        filtrosAgrupados: buildFiltrosAgrupados(),
        ordenTexto,
        agrupacionTexto,
        topNTexto: topN === 'todos' ? 'Todos' : `Primeros ${topN}`,
        comparacionTexto: rangoComparacion?.label,
        indicadores: indicadoresConComparacion,
        slices,
        mostrarMontoEnDesglose,
        columnas: columnasVisibles,
        filasPlanas: filasFinales,
        gruposDetalle,
        opcionesPdf,
      });
      showToast(`Excel descargado: ${archivo}`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al generar el archivo Excel.', 'error');
    } finally {
      setGenerandoExcel(false);
    }
  };

  const renderControlAvanzado = (f: DefinicionFiltroAvanzado) => {
    const val = filtros.avanzados[f.id];
    const setVal = (nuevo: unknown) =>
      setFiltros((p) => ({ ...p, avanzados: { ...p.avanzados, [f.id]: nuevo } }));
    const opts = f.opciones || (f.opcionesKey ? opcionesDinamicas[f.opcionesKey] || [] : []);

    switch (f.tipo) {
      case 'searchable_select':
        return (
          <SearchableSelect
            key={f.id}
            label={f.label}
            value={String(val || '')}
            onChange={(v) => setVal(v)}
            options={opts}
          />
        );
      case 'multiselect':
      case 'searchable_multiselect':
        return (
          <MultiSelectDropdown
            key={f.id}
            label={f.label}
            values={Array.isArray(val) ? (val as string[]) : []}
            onChange={(v) => setVal(v)}
            options={opts}
            searchable={f.tipo === 'searchable_multiselect'}
          />
        );
      case 'select':
        return (
          <div key={f.id} className="rep-field">
            <label htmlFor={`adv-${f.id}`} className="rep-label">
              {f.label}
            </label>
            <select
              id={`adv-${f.id}`}
              value={String(val || '')}
              onChange={(e) => setVal(e.target.value)}
              className="rep-ctrl"
            >
              <option value="">Todos</option>
              {opts.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        );
      case 'boolean':
        return (
          <div key={f.id} className="rep-field">
            <label htmlFor={`adv-${f.id}`} className="rep-label">
              {f.label}
            </label>
            <select
              id={`adv-${f.id}`}
              value={String(val || '')}
              onChange={(e) => setVal(e.target.value)}
              className="rep-ctrl"
            >
              <option value="">Todos</option>
              <option value="si">Sí</option>
              <option value="no">No</option>
            </select>
          </div>
        );
      case 'number_range':
        return (
          <NumberRangeInput
            key={f.id}
            label={f.label}
            value={(val as RangoNumerico) || { min: '', max: '' }}
            onChange={(v) => setVal(v)}
            error={erroresRangos[f.id]}
            isCurrency={f.isCurrency}
          />
        );
      case 'date_range':
        return (
          <DateRangeInput
            key={f.id}
            label={f.label}
            value={(val as RangoFechas) || { desde: '', hasta: '' }}
            onChange={(v) => setVal(v)}
            error={erroresRangos[f.id]}
          />
        );
      case 'hour_range':
        return (
          <HourRangeSelect
            key={f.id}
            label={f.label}
            value={(val as RangoHoras) || { desde: '', hasta: '' }}
            onChange={(v) => setVal(v)}
            error={erroresRangos[f.id]}
          />
        );
      default:
        return (
          <div key={f.id} className="rep-field">
            <label htmlFor={`adv-${f.id}`} className="rep-label">
              {f.label}
            </label>
            <input
              id={`adv-${f.id}`}
              type="text"
              placeholder={f.placeholder || 'Contiene…'}
              value={String(val || '')}
              onChange={(e) => setVal(e.target.value)}
              className="rep-ctrl"
            />
          </div>
        );
    }
  };

  const renderCell = (row: FilaEnriquecida, colIdx: number) => {
    const col = columnasVisibles[colIdx];
    if (!col) return '—';
    if (col.format) return col.format(row);
    const raw = col.getRaw(row);
    return raw === null || raw === undefined || raw === '' ? '—' : String(raw);
  };

  const principalOpts =
    cfg.desplegablePrincipal?.opciones ||
    (cfg.desplegablePrincipal?.opcionesKey
      ? opcionesDinamicas[cfg.desplegablePrincipal.opcionesKey] || []
      : []);

  return (
    <section className="admin-panel rep-panel" aria-labelledby="rep-section-title">
      {/* 1. Encabezado + Opciones + Exportar */}
      <header className="rep-header">
        <div>
          <p className="rep-eyebrow">Analítica administrativa</p>
          <h2 id="rep-section-title" className="rep-title">{cfg.label}</h2>
          <p className="rep-subtitle">
            Filtra, agrupa, compara periodos y exporta el reporte en PDF o Excel.
          </p>
        </div>
        <div className="rep-header-actions">
          <button
            type="button"
            className="rep-btn rep-btn-outline"
            onClick={() => void cargarDatos(true)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'rep-spin' : ''} aria-hidden="true" />
            <span>{loading ? 'Actualizando…' : 'Actualizar'}</span>
          </button>
          <OpcionesPdfMenu opciones={opcionesPdf} onChange={setOpcionesPdf} />
          <button
            type="button"
            className="rep-btn rep-btn-outline"
            onClick={() => void handleDescargarExcel()}
            disabled={loading || filasFinales.length === 0 || generandoExcel}
          >
            <FileSpreadsheet size={15} aria-hidden="true" />
            <span>{generandoExcel ? 'Generando…' : 'Descargar Excel'}</span>
          </button>
          <button
            type="button"
            className="rep-btn rep-btn-primary"
            onClick={() => void handleDescargarPdf()}
            disabled={loading || filasFinales.length === 0 || generandoPdf}
          >
            <Download size={15} aria-hidden="true" />
            <span>{generandoPdf ? 'Generando…' : 'Descargar PDF'}</span>
          </button>
        </div>
      </header>

      {/* 2. Tipo de reporte + Configuraciones guardadas */}
      <section className="rep-filter-box rep-grid-12">
        <div className="rep-col-4">
          <label htmlFor="selector-tipo-reporte" className="rep-label">
            Tipo de reporte
          </label>
          <select
            id="selector-tipo-reporte"
            value={tipoReporte}
            onChange={(e) => resetParaTipo(e.target.value as TipoReporte)}
            className="rep-ctrl rep-ctrl-bold"
          >
            {LISTA_REPORTES_ORDEN.map((id) => (
              <option key={id} value={id}>
                {CONFIG_REPORTES_AVANZADOS[id].label}
              </option>
            ))}
          </select>
        </div>

        <div className="rep-col-5">
          <label htmlFor="selector-config-guardada" className="rep-label">
            Configuraciones guardadas
          </label>
          <div className="rep-inline-row">
            <select
              id="selector-config-guardada"
              value={configSeleccionadaId}
              onChange={(e) => handleCargarConfig(e.target.value)}
              className="rep-ctrl"
            >
              <option value="">
                {guardadas.length > 0
                  ? 'Seleccionar configuración guardada…'
                  : 'Sin configuraciones guardadas'}
              </option>
              {guardadas.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre} ({CONFIG_REPORTES_AVANZADOS[g.tipoReporte].label})
                </option>
              ))}
            </select>
            {configSeleccionadaId && (
              <button
                type="button"
                className="rep-btn rep-btn-outline rep-btn-danger"
                onClick={handleEliminarConfig}
                title="Eliminar configuración"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="rep-col-3 rep-align-end">
          <button
            type="button"
            className="rep-btn rep-btn-outline"
            onClick={() => setModalGuardarOpen(true)}
          >
            <Bookmark size={15} aria-hidden="true" />
            <span>Guardar configuración</span>
          </button>
        </div>
      </section>

      {error ? (
        <div role="alert" className="rep-error-box">
          <p>{error}</p>
          <button type="button" className="rep-btn rep-btn-outline" onClick={() => void cargarDatos(true)}>
            Reintentar
          </button>
        </div>
      ) : (
        <>
          {/* 3. Barra de filtros base + fechas */}
          <section aria-label="Filtros de búsqueda" className="rep-filter-box rep-stack">
            <div className="rep-grid-12">
              <div className="rep-col-4">
                <label htmlFor="rep-buscar" className="rep-label">
                  Buscar
                </label>
                <div className="rep-input-icon-wrap">
                  <input
                    id="rep-buscar"
                    type="text"
                    value={filtros.busqueda}
                    onChange={(e) => setFiltros((p) => ({ ...p, busqueda: e.target.value }))}
                    placeholder={cfg.placeholderBuscador}
                    className="rep-ctrl rep-ctrl-with-icon"
                  />
                  <Search size={15} className="rep-input-icon" aria-hidden="true" />
                </div>
              </div>

              <div className="rep-col-2">
                <label htmlFor="rep-buscar-en" className="rep-label">
                  Buscar en
                </label>
                <select
                  id="rep-buscar-en"
                  value={filtros.buscarEn}
                  onChange={(e) => setFiltros((p) => ({ ...p, buscarEn: e.target.value }))}
                  className="rep-ctrl"
                >
                  {cfg.camposBusqueda.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rep-col-2">
                <label htmlFor="rep-coincidencia" className="rep-label">
                  Coincidencia
                </label>
                <select
                  id="rep-coincidencia"
                  value={filtros.coincidencia}
                  onChange={(e) =>
                    setFiltros((p) => ({ ...p, coincidencia: e.target.value as CoincidenciaTexto }))
                  }
                  className="rep-ctrl"
                >
                  <option value="contiene">Contiene</option>
                  <option value="empieza">Empieza con</option>
                  <option value="exacto">Coincide exacto</option>
                </select>
              </div>

              <div className="rep-col-2">
                <label htmlFor="rep-excluir" className="rep-label">
                  Excluir texto
                </label>
                <input
                  id="rep-excluir"
                  type="text"
                  value={filtros.excluirTexto}
                  onChange={(e) => setFiltros((p) => ({ ...p, excluirTexto: e.target.value }))}
                  placeholder="No contiene…"
                  className="rep-ctrl"
                />
              </div>

              {cfg.desplegablePrincipal && (
                <div className="rep-col-2">
                  {cfg.desplegablePrincipal.multiple ? (
                    <MultiSelectDropdown
                      label={cfg.desplegablePrincipal.label}
                      values={filtros.principal}
                      onChange={(vals) => setFiltros((p) => ({ ...p, principal: vals }))}
                      options={principalOpts}
                    />
                  ) : (
                    <div className="rep-field">
                      <label htmlFor="rep-principal" className="rep-label">
                        {cfg.desplegablePrincipal.label}
                      </label>
                      <select
                        id="rep-principal"
                        value={filtros.principal[0] || ''}
                        onChange={(e) =>
                          setFiltros((p) => ({
                            ...p,
                            principal: e.target.value ? [e.target.value] : [],
                          }))
                        }
                        className="rep-ctrl"
                      >
                        <option value="">Todos</option>
                        {principalOpts.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>

            {cfg.tieneFecha && (
              <div className="rep-grid-12 rep-divider-top">
                <div className="rep-col-2">
                  <label htmlFor="rep-periodo" className="rep-label">
                    Periodo rápido
                  </label>
                  <select
                    id="rep-periodo"
                    value={filtros.periodoRapido}
                    onChange={(e) => {
                      const per = e.target.value as PeriodoRapido;
                      if (per === 'personalizado') {
                        setFiltros((p) => ({ ...p, periodoRapido: per }));
                      } else {
                        const r = calcularRangoPeriodoRapido(per);
                        setFiltros((p) => ({
                          ...p,
                          periodoRapido: per,
                          desde: r.desde,
                          hasta: r.hasta,
                        }));
                      }
                    }}
                    className="rep-ctrl"
                  >
                    {OPCIONES_PERIODO_RAPIDO.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rep-col-2">
                  <label htmlFor="rep-desde" className="rep-label">
                    Desde
                  </label>
                  <input
                    id="rep-desde"
                    type="date"
                    value={filtros.desde}
                    onChange={(e) =>
                      setFiltros((p) => ({
                        ...p,
                        desde: e.target.value,
                        periodoRapido: e.target.value || p.hasta ? 'personalizado' : '',
                      }))
                    }
                    className="rep-ctrl"
                  />
                </div>

                <div className="rep-col-2">
                  <label htmlFor="rep-hasta" className="rep-label">
                    Hasta
                  </label>
                  <input
                    id="rep-hasta"
                    type="date"
                    value={filtros.hasta}
                    onChange={(e) =>
                      setFiltros((p) => ({
                        ...p,
                        hasta: e.target.value,
                        periodoRapido: p.desde || e.target.value ? 'personalizado' : '',
                      }))
                    }
                    className={`rep-ctrl${erroresRangos.__fecha_base__ ? ' rep-ctrl-error' : ''}`}
                  />
                  {erroresRangos.__fecha_base__ && (
                    <p role="alert" className="rep-field-error">
                      <AlertCircle size={13} aria-hidden="true" />
                      <span>{erroresRangos.__fecha_base__}</span>
                    </p>
                  )}
                </div>

                <div className="rep-col-2">
                  <label htmlFor="rep-anio" className="rep-label">
                    Año
                  </label>
                  <select
                    id="rep-anio"
                    value={filtros.anio}
                    onChange={(e) => setFiltros((p) => ({ ...p, anio: e.target.value }))}
                    className="rep-ctrl"
                  >
                    <option value="">Todos</option>
                    {aniosDisponibles.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rep-col-2">
                  <MultiSelectDropdown
                    label="Mes"
                    values={filtros.meses}
                    onChange={(v) => setFiltros((p) => ({ ...p, meses: v }))}
                    options={OPCIONES_MESES}
                  />
                </div>

                <div className="rep-col-2">
                  <MultiSelectDropdown
                    label="Día de la semana"
                    values={filtros.diasSemana}
                    onChange={(v) => setFiltros((p) => ({ ...p, diasSemana: v }))}
                    options={OPCIONES_DIAS_SEMANA}
                  />
                </div>
              </div>
            )}

            <div className="rep-filter-footer">
              <div className="rep-inline-row">
                <button
                  type="button"
                  onClick={() => setAvanzadosAbiertos((p) => !p)}
                  aria-expanded={avanzadosAbiertos}
                  className={`rep-btn rep-btn-outline${
                    avanzadosAbiertos || totalAvanzadosActivos > 0 ? ' rep-btn-active' : ''
                  }`}
                >
                  <Filter size={14} aria-hidden="true" />
                  <span>Filtros avanzados ({totalAvanzadosActivos})</span>
                  {avanzadosAbiertos ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                <span aria-live="polite" className="rep-count-text">
                  {filasFinales.length} {filasFinales.length === 1 ? 'resultado' : 'resultados'}
                </span>
              </div>

              {etiquetasActivas.length > 0 && (
                <button type="button" onClick={limpiarTodosFiltros} className="rep-link-clear">
                  <X size={14} aria-hidden="true" />
                  <span>Limpiar filtros</span>
                </button>
              )}
            </div>
          </section>

          {/* 4. Acordeón de Filtros Avanzados */}
          {avanzadosAbiertos && (
            <section className="rep-filter-box rep-stack">
              <div className="rep-adv-header">
                <span className="rep-adv-title">Filtros avanzados de {cfg.label}</span>
                <div className="rep-inline-row">
                  <button
                    type="button"
                    className="rep-link-btn"
                    onClick={() => {
                      const all: Record<string, boolean> = {};
                      cfg.grupos.forEach((g) => (all[g] = true));
                      setGruposAbiertos(all);
                    }}
                  >
                    Expandir todo
                  </button>
                  <span>|</span>
                  <button
                    type="button"
                    className="rep-link-btn"
                    onClick={() => setGruposAbiertos({})}
                  >
                    Contraer todo
                  </button>
                </div>
              </div>

              {cfg.grupos.map((grupo) => {
                const abierto = Boolean(gruposAbiertos[grupo]);
                const activos = conteoAvanzadosPorGrupo[grupo] || 0;
                const camposGrupo = cfg.filtrosAvanzados.filter((f) => f.grupo === grupo);
                return (
                  <div key={grupo} className="rep-accordion-item">
                    <button
                      type="button"
                      aria-expanded={abierto}
                      onClick={() => setGruposAbiertos((p) => ({ ...p, [grupo]: !p[grupo] }))}
                      className="rep-accordion-trigger"
                    >
                      <span className="rep-inline-row">
                        <span>{grupo}</span>
                        {activos > 0 && <span className="rep-badge">{activos}</span>}
                      </span>
                      {abierto ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                    {abierto && (
                      <div className="rep-accordion-body">
                        {camposGrupo.map(renderControlAvanzado)}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {/* 5. Chips de filtros activos */}
          {etiquetasActivas.length > 0 && (
            <div className="rep-chips-bar" aria-label="Filtros activos">
              {etiquetasActivas.map((tag) => (
                <span key={tag.key} className="rep-chip">
                  <strong>{tag.etiqueta}:</strong> {tag.valor}
                  <button
                    type="button"
                    onClick={tag.onRemove}
                    aria-label={`Quitar filtro ${tag.etiqueta}`}
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* 6. Personalización del reporte */}
          <section className="rep-filter-box rep-grid-12">
            <div className="rep-col-2">
              <label htmlFor="rep-ord1" className="rep-label">
                Ordenar por
              </label>
              <div className="rep-inline-row">
                <select
                  id="rep-ord1"
                  value={ordenPrincipal}
                  onChange={(e) => setOrdenPrincipal(e.target.value)}
                  className="rep-ctrl"
                >
                  <option value="">Por defecto</option>
                  {cfg.columnas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.header}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setOrdenPrincipalDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="rep-icon-btn"
                  title="Cambiar dirección"
                >
                  {ordenPrincipalDir === 'asc' ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
                </button>
              </div>
            </div>

            <div className="rep-col-2">
              <label htmlFor="rep-ord2" className="rep-label">
                Orden secundario
              </label>
              <div className="rep-inline-row">
                <select
                  id="rep-ord2"
                  value={ordenSecundario}
                  disabled={!ordenPrincipal}
                  onChange={(e) => setOrdenSecundario(e.target.value)}
                  className="rep-ctrl"
                >
                  <option value="">Ninguno</option>
                  {cfg.columnas
                    .filter((c) => c.id !== ordenPrincipal)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.header}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!ordenSecundario}
                  onClick={() => setOrdenSecundarioDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="rep-icon-btn"
                >
                  {ordenSecundarioDir === 'asc' ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
                </button>
              </div>
            </div>

            <div className="rep-col-2">
              <label htmlFor="rep-agrupar" className="rep-label">
                Agrupar por
              </label>
              <select
                id="rep-agrupar"
                value={agruparPor}
                onChange={(e) => setAgruparPor(e.target.value)}
                className="rep-ctrl"
              >
                <option value="">Sin agrupación</option>
                {cfg.opcionesAgrupar.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="rep-col-1">
              <label htmlFor="rep-topn" className="rep-label">
                Primeros
              </label>
              <select
                id="rep-topn"
                value={topN}
                onChange={(e) => setTopN(e.target.value as TopNValor)}
                className="rep-ctrl"
              >
                <option value="todos">Todos</option>
                <option value="5">5</option>
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </div>

            <div className="rep-col-2">
              <label htmlFor="rep-grafica" className="rep-label">
                Gráfica por
              </label>
              <select
                id="rep-grafica"
                value={graficaPor}
                onChange={(e) => setGraficaPor(e.target.value)}
                className="rep-ctrl"
              >
                {cfg.opcionesGrafica.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="rep-col-1">
              <ColumnasSelectorMenu
                columnas={cfg.columnas}
                seleccionadas={columnasVisiblesIds}
                onChange={setColumnasVisiblesIds}
              />
            </div>

            <div className="rep-col-2">
              <label htmlFor="rep-comparar" className="rep-label">
                Comparar con
              </label>
              <select
                id="rep-comparar"
                value={compararCon}
                disabled={!cfg.tieneFecha || !filtros.desde || !filtros.hasta}
                onChange={(e) => setCompararCon(e.target.value as CompararCon)}
                className="rep-ctrl"
              >
                <option value="ninguno">Sin comparación</option>
                <option value="periodo_anterior">Periodo anterior</option>
                <option value="anio_anterior">Año anterior</option>
              </select>
            </div>
          </section>

          {loading ? (
            <div className="rep-card rep-loading" role="status">
              Cargando datos del reporte…
            </div>
          ) : filasFinales.length === 0 ? (
            <div className="rep-card rep-empty">
              <p>
                {filasEnriquecidas.length > 0 && etiquetasActivas.length > 0
                  ? 'No hay resultados con estos filtros.'
                  : `Sin registros disponibles en ${cfg.label}.`}
              </p>
              {etiquetasActivas.length > 0 && (
                <button type="button" className="rep-btn rep-btn-outline" onClick={limpiarTodosFiltros}>
                  Limpiar filtros
                </button>
              )}
            </div>
          ) : (
            <>
              {/* 7. Tarjetas KPI al estilo nativo del sistema */}
              <dl className="dashboard-cards" aria-label="Indicadores del reporte">
                {indicadoresConComparacion.map((ind) => (
                  <div key={ind.id} className="dashboard-card">
                    <dt>{ind.label}</dt>
                    <dd>
                      {ind.valorFormateado}
                      {ind.variacionTexto && (
                        <span className="dashboard-comparison">
                          Ant: {ind.anteriorTexto}{' '}
                          {ind.delta !== undefined && ind.delta > 0
                            ? '▲'
                            : ind.delta !== undefined && ind.delta < 0
                              ? '▼'
                              : '='}{' '}
                          {ind.variacionTexto}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* 8. Gráficas específicas por tipo de reporte + Desglose */}
              <ReportesGraficas
                tipoReporte={tipoReporte}
                filas={filasFinales}
                graficaDef={graficaDef}
                slices={slices}
                mostrarMontoEnDesglose={mostrarMontoEnDesglose}
              />

              {/* 9. Tabla de Detalle */}
              <section className="rep-card rep-card-flush">
                <div className="rep-detail-head">
                  <div>
                    <h3>Detalle de {cfg.label}</h3>
                    <p>{filasFinales.length} registro(s) incluidos en pantalla, PDF y Excel.</p>
                  </div>
                </div>
                <div className="rep-table-scroll">
                  <table className="rep-table">
                    <thead>
                      <tr>
                        {columnasVisibles.map((col) => (
                          <th
                            key={col.id}
                            className={
                              col.align === 'right' ? 'num' : col.align === 'center' ? 'center' : ''
                            }
                          >
                            {col.header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {gruposDetalle.length > 0
                        ? gruposDetalle.map((grp) => (
                            <React.Fragment key={grp.titulo}>
                              <tr className="rep-group-row">
                                <td colSpan={columnasVisibles.length}>
                                  {grp.titulo} ({grp.filas.length})
                                </td>
                              </tr>
                              {grp.filas.map((row) => (
                                <tr key={row.id}>
                                  {columnasVisibles.map((col, cIdx) => (
                                    <td
                                      key={col.id}
                                      className={
                                        col.align === 'right'
                                          ? 'num'
                                          : col.align === 'center'
                                            ? 'center'
                                            : ''
                                      }
                                    >
                                      {renderCell(row, cIdx)}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                              {grp.subtotales && (
                                <tr className="rep-subtotal-row">
                                  {grp.subtotales.map((val, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className={columnasVisibles[cIdx]?.align === 'right' ? 'num' : ''}
                                    >
                                      {val}
                                    </td>
                                  ))}
                                </tr>
                              )}
                            </React.Fragment>
                          ))
                        : filasPagina.map((row) => (
                            <tr key={row.id}>
                              {columnasVisibles.map((col, cIdx) => (
                                <td
                                  key={col.id}
                                  className={
                                    col.align === 'right'
                                      ? 'num'
                                      : col.align === 'center'
                                        ? 'center'
                                        : ''
                                  }
                                >
                                  {renderCell(row, cIdx)}
                                </td>
                              ))}
                            </tr>
                          ))}
                    </tbody>
                    {filaTotales && (
                      <tfoot>
                        <tr className="rep-total-row">
                          {filaTotales.map((val, cIdx) => (
                            <td
                              key={cIdx}
                              className={columnasVisibles[cIdx]?.align === 'right' ? 'num' : ''}
                            >
                              {val}
                            </td>
                          ))}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {gruposDetalle.length === 0 && pageCount > 1 && (
                  <div className="rep-pagination">
                    <span>
                      Mostrando página <strong>{paginaSegura + 1}</strong> de{' '}
                      <strong>{pageCount}</strong> ({filasFinales.length} registros)
                    </span>
                    <div className="rep-inline-row">
                      <button
                        type="button"
                        className="rep-btn rep-btn-outline"
                        disabled={paginaSegura <= 0}
                        onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                      >
                        <ChevronLeft size={14} /> Anterior
                      </button>
                      <button
                        type="button"
                        className="rep-btn rep-btn-outline"
                        disabled={paginaSegura >= pageCount - 1}
                        onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
                      >
                        Siguiente <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}

      {/* Modal Guardar Configuración */}
      {modalGuardarOpen &&
        createPortal(
          <div className="rep-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="rep-modal-title">
            <div className="rep-modal">
              <h3 id="rep-modal-title">Guardar configuración de reporte</h3>
              <p>Se guarda en este navegador para {cfg.label}.</p>
              <label className="rep-field">
                <span className="rep-label">Nombre de la configuración</span>
                <input
                  type="text"
                  autoFocus
                  value={nombreConfig}
                  onChange={(e) => setNombreConfig(e.target.value)}
                  placeholder="Ej. Ventas en efectivo últimos 7 días"
                  className="rep-ctrl"
                />
              </label>
              <div className="rep-modal-actions">
                <button type="button" className="rep-btn rep-btn-outline" onClick={() => setModalGuardarOpen(false)}>
                  Cancelar
                </button>
                <button type="button" className="rep-btn rep-btn-primary" onClick={handleGuardarConfig}>
                  Guardar
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Toast flotante */}
      {toast &&
        createPortal(
          <div
            className={`report-toast report-toast-${toast.kind === 'warning' ? 'success' : toast.kind}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            aria-live="polite"
          >
            {toast.kind === 'error' ? (
              <AlertCircle size={18} className="report-toast-icon" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={18} className="report-toast-icon" aria-hidden="true" />
            )}
            <span className="report-toast-text">{toast.text}</span>
            <button
              type="button"
              className="report-toast-close"
              aria-label="Cerrar notificación"
              onClick={() => setToast(null)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>,
          document.body,
        )}
    </section>
  );
};
