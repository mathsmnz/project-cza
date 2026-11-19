// src/router/index.ts

import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import LoginView from '@/views/LoginView.vue'
import SetupView from '@/views/SetupView.vue'
import AboutView from '@/views/AboutView.vue'
import { useAuthStore } from '@/stores/auth'
import DashboardView from '@/views/DashboardView.vue'
import OverviewPanel from '@/components/dashboard/overview/OverviewPanel.vue'
import ProjectsPanel from '@/components/dashboard/projects/ProjectsPanel.vue'
import UsersPanel from '@/components/dashboard/users/UsersPanel.vue'
import AnalyticsPanel from '@/components/dashboard/analytics/AnalyticsPanel.vue'
import ArmPanel from '@/components/dashboard/arm/ArmPanel.vue'
import ActivateView from '@/views/ActivateView.vue'
import PasswordView from '@/views/PasswordView.vue'
import { getSetupStatus } from '@/api/axios'

let systemInitialized: boolean | null = null

export function setSystemInitialized(val: boolean | null) {
  systemInitialized = val
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/setup', name: 'setup', component: SetupView },
    { path: '/login', name: 'login', component: LoginView },
    { path: '/activate', name: 'activate', component: ActivateView },
    { path: '/password', name: 'password', component: PasswordView },
    { path: '/about', name: 'about', component: AboutView },
    {
      path: '/dashboard',
      component: DashboardView, // This component is the layout
      meta: { requiresAuth: true },
      // Redirect /dashboard to its first child
      redirect: '/dashboard/overview',
      children: [
        // --- FIX: Paths are now relative ---
        {
          path: 'overview', // Renders at /dashboard/overview
          name: 'DashboardOverview',
          meta: { title: 'overview' },
          component: OverviewPanel,
        },
        {
          path: 'projects', // Renders at /dashboard/projects
          name: 'DashboardProjects',
          meta: { title: 'projects' },
          component: ProjectsPanel,
        },
        {
          path: 'users', // Renders at /dashboard/users
          name: 'DashboardUsers',
          meta: { title: 'users' },
          component: UsersPanel,
        },
        {
          path: 'analytics', // Renders at /dashboard/analytics
          name: 'DashboardAnalytics',
          meta: { title: 'Analytics' },
          component: AnalyticsPanel,
        },
        {
          path: 'arm',
          name: 'DashboardArm',
          meta: { title: 'ARM' },
          component: ArmPanel,
        },
      ],
    },
  ],
})

// Global navigation guard
router.beforeEach(async (to, from, next) => {
  // 1. Uninitialized installation check
  if (systemInitialized !== true) {
    try {
      const status = await getSetupStatus()
      systemInitialized = status.initialized
      if (!systemInitialized && to.name !== 'setup') {
        return next({ name: 'setup' })
      }
      if (systemInitialized && to.name === 'setup') {
        return next({ name: 'login' })
      }
    } catch {
      // If setup status cannot be reached, let /setup handle its error state
      if (to.name === 'setup') {
        return next()
      }
    }
  } else if (to.name === 'setup') {
    return next({ name: 'login' })
  }

  // 2. Authentication check
  if (to.meta.requiresAuth) {
    const auth = useAuthStore()
    if (auth.isAuthenticated) {
      return next()
    }
    const success = await auth.attemptRefresh()
    if (success) {
      return next()
    }
    return next({ name: 'login', query: { redirect: to.fullPath } })
  } else {
    return next()
  }
})

export default router
