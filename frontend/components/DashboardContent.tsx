'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { useDashboard } from './modules/useDashboard';
import type { ModuleType, NavigationContext } from './modules/types';
import ProfileModule from './modules/ProfileModule';
import ResourcesModule from './modules/ResourcesModule';
import PathModule from './modules/PathModule';
import TutorModule from './modules/TutorModule';
import AssessmentModule from './modules/AssessmentModule';
import RagKnowledgeModule from './modules/RagKnowledgeModule';
import CollaborationModule from './modules/CollaborationModule';
import QuizModule from './modules/QuizModule';
import AnalyticsModule from './modules/AnalyticsModule';
import WorkSpaceSection from './WorkSpaceSection';
import ThemeToggle from './shared/ThemeToggle';

// 模块覆盖层动画
const overlayVariants = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 16 },
};

export default function DashboardContent() {
  const d = useDashboard();

  const requireLogin = (callback: () => void) => {
    const hasToken = !!localStorage.getItem('auth_token');
    const isGuest = localStorage.getItem('is_guest') === 'true';
    if (!hasToken || isGuest) {
      sessionStorage.setItem('guest_prompt', '1');
      window.location.href = '/';
      return;
    }
    callback();
  };

  // ESC 关闭模块
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && d.activeModule) {
        d.setActiveModule(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [d.activeModule]);

  const navigateToModule = (moduleId: ModuleType, ctx?: NavigationContext) => {
    requireLogin(() => {
      if (ctx?.subject) d.setSubject(ctx.subject);
      if (ctx?.topic) d.setTopic(ctx.topic);
      if (ctx?.learningGoal) d.setLearningGoal(ctx.learningGoal);
      if (ctx?.tutorSubject) d.setTutorSubject(ctx.tutorSubject);
      d.setActiveModule(moduleId);
    });
  };

  const renderModule = () => {
    switch (d.activeModule) {
      case 'profile':
        return (
          <ProfileModule
            currentStep={d.currentStep} currentDimension={d.currentDimension}
            currentChat={d.currentChat} dimensionChats={d.dimensionChats}
            profileLoading={d.profileLoading} profileData={d.profileData}
            handleSendMessage={d.handleSendMessage} goToPreviousStep={d.goToPreviousStep}
            goToNextStep={d.goToNextStep} profileTab={d.profileTab} setProfileTab={d.setProfileTab}
            currentSemester={d.currentSemester} setCurrentSemester={d.setCurrentSemester}
            semesters={d.semesters} courses={d.courses} courseLoading={d.courseLoading}
            handleSaveCourses={d.handleSaveCourses}
            handleUpdateProfileField={d.handleUpdateProfileField}
            handleImportCourses={d.handleImportCourses}
            handleConfirmImportCourses={d.handleConfirmImportCourses}
          />
        );
      case 'resources':
        return (
          <ResourcesModule
            subject={d.subject} setSubject={d.setSubject} topic={d.topic} setTopic={d.setTopic}
            selectedTypes={d.selectedTypes} setSelectedTypes={d.setSelectedTypes}
            difficulty={d.difficulty} setDifficulty={d.setDifficulty}
            resourceLoading={d.resourceLoading} resources={d.resources}
            handleGenerateResources={d.handleGenerateResources} getTypeName={d.getTypeName}
            resourceProgress={d.resourceProgress} resourceCurrentType={d.resourceCurrentType}
            resourceTotal={d.resourceTotal} resourceDone={d.resourceDone}
          />
        );
      case 'path':
        return (
          <PathModule
            learningGoal={d.learningGoal} setLearningGoal={d.setLearningGoal}
            learningPath={d.learningPath} pathLoading={d.pathLoading}
            handlePlanPath={d.handlePlanPath} pathStreamContent={d.pathStreamContent}
            studyPlans={d.studyPlans}
            planLoading={d.planLoading} handleGeneratePlan={d.handleGeneratePlan}
            onNavigateModule={navigateToModule}
          />
        );
      case 'tutor':
        return (
          <TutorModule
            question={d.question} setQuestion={d.setQuestion}
            tutorSubject={d.tutorSubject} setTutorSubject={d.setTutorSubject}
            tutorMessages={d.tutorMessages} tutorLoading={d.tutorLoading}
            handleAskTutor={d.handleAskTutor} streamingContent={d.streamingContent}
          />
        );
      case 'assessment':
        return (
          <AssessmentModule
            assessLoading={d.assessLoading} assessment={d.assessment}
            assessTab={d.assessTab} setAssessTab={d.setAssessTab} handleAssess={d.handleAssess}
            analysisFiles={d.analysisFiles} setAnalysisFiles={d.setAnalysisFiles}
            analysisDragOver={d.analysisDragOver} setAnalysisDragOver={d.setAnalysisDragOver}
            analyzing={d.analyzing} analysisResult={d.analysisResult}
            analysisFileInputRef={d.analysisFileInputRef}
            analysisSubject={d.analysisSubject} setAnalysisSubject={d.setAnalysisSubject}
            analysisTopic={d.analysisTopic} setAnalysisTopic={d.setAnalysisTopic}
            analysisDifficulty={d.analysisDifficulty} setAnalysisDifficulty={d.setAnalysisDifficulty}
            addAnalysisFiles={d.addAnalysisFiles} removeAnalysisFile={d.removeAnalysisFile}
            formatFileSize={d.formatFileSize} getFileIcon={d.getFileIcon} handleAnalyze={d.handleAnalyze}
          />
        );
      case 'rag':
        return <RagKnowledgeModule />;
      case 'collaboration':
        return <CollaborationModule />;
      case 'quiz':
        return <QuizModule />;
      case 'analytics':
        return <AnalyticsModule />;
      default:
        return null;
    }
  };

  return (
    <div className="relative h-screen overflow-hidden" data-dashboard-container style={{ background: 'var(--bg)' }}>
      {/* 工作台（唯一主页面） */}
      <WorkSpaceSection onNavigateModule={navigateToModule} />

      {/* 模块覆盖层 — 完全不透明，避免底层内容干扰阅读 */}
      <AnimatePresence>
        {d.activeModule && (
          <motion.div
            key="module-overlay"
            variants={overlayVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 z-30 overflow-y-auto"
            style={{ background: 'var(--bg)' }}
          >
            {/* 顶部工具条 */}
            <div
              className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-8 py-3 sm:py-4 border-b"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <button
                onClick={() => d.setActiveModule(null)}
                className="flex items-center gap-2 sm:gap-2.5 px-3 sm:px-4 py-2 rounded-sm border transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                style={{ borderColor: 'var(--line)', color: 'var(--ink-2)' }}
              >
                <ArrowRight className="w-4 h-4 rotate-180" />
                <span className="text-sm font-medium tracking-wide">返回工作台</span>
              </button>
              <div className="flex items-center gap-2 sm:gap-2.5">
                <ThemeToggle />
                <button
                  onClick={() => d.setActiveModule(null)}
                  aria-label="关闭"
                  className="p-2 rounded-sm border transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  style={{ borderColor: 'var(--line)', color: 'var(--ink-3)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-4 sm:px-8 py-5 sm:py-8 max-w-7xl mx-auto">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06, duration: 0.3 }}
              >
                {renderModule()}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
