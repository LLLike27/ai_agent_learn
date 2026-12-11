<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import type { ECharts, EChartsOption } from 'echarts'

const props = defineProps<{
  items: Array<{ type: string; count: number }>
}>()

const elRef = ref<HTMLDivElement | null>(null)
let chart: ECharts | null = null
let ro: ResizeObserver | null = null

function updateChart() {
  if (!chart) return
  const data = props.items.length
    ? props.items.map((item) => ({ name: item.type, value: item.count }))
    : [{ name: '暂无', value: 0 }]
  chart.setOption({
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie',
        radius: ['42%', '68%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#fff', borderWidth: 2 },
        label: { fontSize: 11, color: '#595959' },
        data,
      },
    ],
  } satisfies EChartsOption)
}

onMounted(() => {
  const el = elRef.value
  if (!el) return
  chart = echarts.init(el)
  updateChart()
  ro = new ResizeObserver(() => chart?.resize())
  ro.observe(el)
})

watch(
  () => props.items,
  () => updateChart(),
  { deep: true },
)

onBeforeUnmount(() => {
  ro?.disconnect()
  ro = null
  chart?.dispose()
  chart = null
})
</script>

<template>
  <div ref="elRef" class="kh-type-pie" />
</template>
