"""Modulo Prompterrr per JLauncherOS: Cognitive Pipeline Architetto-Critico & Context Cache."""

from .architect import ArchitectStage, architect
from .context_cache import ContextCache, context_cache
from .context_mapper import ContextMapper, ProjectContext
from .critic import CriticStage, PrompterrrPipeline, prompterrr_pipeline
from .ecosystem_router import EcosystemRouter, ProjectDefinition, RouteDecision, ecosystem_router
from .git_manager import GitSafetyError, GitSafetyManager

__all__ = [
    "ContextCache",
    "context_cache",
    "ContextMapper",
    "ProjectContext",
    "ArchitectStage",
    "architect",
    "CriticStage",
    "EcosystemRouter",
    "ProjectDefinition",
    "RouteDecision",
    "ecosystem_router",
    "GitSafetyError",
    "GitSafetyManager",
    "PrompterrrPipeline",
    "prompterrr_pipeline",
]
