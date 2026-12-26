---
version: alpha
name: OwnDock Console
description: 自托管应用交付与运维控制台 UI 2.7
colors:
  dark:
    canvas: "#090E1A"
    surface: "#111827"
    elevated: "#192338"
    soft: "#162034"
    track: "#253451"
    line: "#26334B"
    border: "#40516C"
    ink: "#EAF1FC"
    muted: "#A8B8D0"
    placeholder: "#92A6C2"
    accent: "#60A5FA"
    accent-bg: "#19345C"
    cyan: "#22D3EE"
    good: "#34D399"
    warning: "#FBBF24"
    warning-bg: "#392C1B"
    danger: "#F87171"
    danger-bg: "#412330"
  light:
    canvas: "#F6F8FC"
    surface: "#FFFFFF"
    elevated: "#FFFFFF"
    soft: "#F1F5FB"
    track: "#E5ECF7"
    line: "#DDE5F0"
    border: "#BFCEE2"
    ink: "#15243D"
    muted: "#50637E"
    placeholder: "#61738B"
    accent: "#1D55C4"
    accent-bg: "#E8F1FF"
    cyan: "#076F83"
    good: "#047857"
    warning: "#93560C"
    warning-bg: "#FFF3DF"
    danger: "#C02636"
    danger-bg: "#FFECEE"
  primary: "#2563EB"
  on-primary: "#FFFFFF"
typography:
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: 14px
    lineHeight: 22px
    fontWeight: 400
  heading:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 26px
    lineHeight: 34px
    fontWeight: 650
  code:
    fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace"
    fontSize: 12px
    lineHeight: 20px
    fontWeight: 400
rounded:
  control: 8px
  panel: 12px
  dialog: 16px
spacing:
  icon: 6px
  action: 8px
  filter: 12px
  section: 16px
  panel: 20px
  page: 24px
  major: 32px
motion:
  feedback:
    duration: 160ms
    timingFunction: ease-out
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
  dark-shell:
    backgroundColor: "{colors.dark.canvas}"
    textColor: "{colors.dark.ink}"
  dark-panel:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.muted}"
  dark-line:
    backgroundColor: "{colors.dark.line}"
  dark-dialog:
    backgroundColor: "{colors.dark.elevated}"
    textColor: "{colors.dark.ink}"
  dark-border:
    backgroundColor: "{colors.dark.border}"
  dark-input:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.placeholder}"
  dark-link:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.accent}"
  dark-chart:
    backgroundColor: "{colors.dark.track}"
    textColor: "{colors.dark.cyan}"
  dark-success:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.good}"
  dark-warning:
    backgroundColor: "{colors.dark.warning-bg}"
    textColor: "{colors.dark.warning}"
  dark-error:
    backgroundColor: "{colors.dark.danger-bg}"
    textColor: "{colors.dark.danger}"
  dark-selection:
    backgroundColor: "{colors.dark.accent-bg}"
    textColor: "{colors.dark.accent}"
  dark-table:
    backgroundColor: "{colors.dark.soft}"
    textColor: "{colors.dark.ink}"
  light-shell:
    backgroundColor: "{colors.light.canvas}"
    textColor: "{colors.light.ink}"
  light-panel:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.muted}"
  light-line:
    backgroundColor: "{colors.light.line}"
  light-dialog:
    backgroundColor: "{colors.light.elevated}"
    textColor: "{colors.light.ink}"
  light-border:
    backgroundColor: "{colors.light.border}"
  light-input:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.placeholder}"
  light-link:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.accent}"
  light-chart:
    backgroundColor: "{colors.light.track}"
    textColor: "{colors.light.cyan}"
  light-success:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.good}"
  light-warning:
    backgroundColor: "{colors.light.warning-bg}"
    textColor: "{colors.light.warning}"
  light-error:
    backgroundColor: "{colors.light.danger-bg}"
    textColor: "{colors.light.danger}"
  light-selection:
    backgroundColor: "{colors.light.accent-bg}"
    textColor: "{colors.light.accent}"
  light-table:
    backgroundColor: "{colors.light.soft}"
    textColor: "{colors.light.ink}"
---
# OwnDock Console

## Overview

先让值班人员看清当前项目、环境和异常，再提供操作。总览展示服务趋势和最近变更。详情页把当前状态和主要操作放在首屏。文案用动词说明结果，保留用户选择的语言和主题。

## Colors

蓝色表示可操作和选中，青色突出数据。绿色、琥珀色、红色分别表示成功、待处理和故障。每个状态同时显示文字或图标。未知值用短横线，不能当作零。终端、品牌插图与侧栏保留深色底。

## Typography

每页一个主标题。中文与英文尽量等高。指标、时间、表格数字等宽对齐。日志和镜像摘要使用等宽字体，详情保留可复制的完整值。

## Layout

页面留白 24px，窄屏缩至 16px。筛选和操作可以换行，保留键盘顺序。资源选择框始终支持搜索。固定列表从 8 项起支持搜索。按显示名称或选项值匹配，忽略大小写和首尾空格。宽表只在表格内容区横向滚动，分页和操作区保持原位。弹窗与抽屉由正文负责纵向滚动。使用细滑块和透明轨道，悬停或聚焦时加深对比，高对比度模式保留系统默认样式。图表保留时间、单位和缺失区间。弹窗和抽屉的提交操作与内容分区。

## Elevation

卡片用边线分组。弹层使用阴影。只有可以点击的元素提供悬停反馈。用户开启减少动态效果时取消装饰动画。

## Shapes

按钮和输入框使用 8px 圆角，卡片 12px，对话框 16px。胶囊形用于状态和计数。

## Components

工具栏每组一个主操作，相邻按钮至少间隔 8px。发布版本展示产物，部署记录环境与结果。流水线节点按执行顺序排列，并行分支保留标识。高风险操作保留权限检查与确认步骤。

## Do's and Don'ts

键盘焦点始终可见。不要用模拟趋势填充空状态。不要通过隐藏页面横向溢出来掩盖布局错误。更新规范后运行 npm run design:generate，再运行 npm run build 和浏览器回归。

## UI 2.4

应用工作台保留应用、环境与时间范围。概览、版本、部署、入口、实例和日志各自独立，浏览器返回可恢复分区。流水线同时使用文字、图形和颜色表示状态，阶段展示已加载日志条数与最近记录时间。构建趋势按时间从左至右排列，统计范围为筛选后最近 20 次。

## UI 2.5

工作台摘要可直接打开实例与部署清单。明确标出异常筛选的范围，提供恢复完整清单的入口。容器状态同时使用文字与颜色。构建日志由用户开启自动跟随，向上滚动时暂停，保留正在阅读的位置。

## UI 2.6

环境对比展示最近更新的部署，避免将失败记录误读为线上版本。切换环境保留时间范围。构建趋势从左到右按时间排列，用符号和颜色区分结果。筛选标明搜索范围，无结果时可一键重置。

## UI 2.7

资源趋势标明采样范围，区分缺失数据和零用量。容器筛选、排序标明仅影响当前页。异常提示说明原因和排查步骤，保留原有操作确认。搜索结果提供独立的工作台按钮，方向键只在主结果之间移动。
