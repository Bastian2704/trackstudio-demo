<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\StoreVersionReviewRequest;
use App\Http\Resources\VersionReviewResource;
use App\Models\Version;
use App\Services\VersionService;
use Auth0\Laravel\Users\StatelessUserContract;
use Illuminate\Http\JsonResponse;

final class VersionReviewController extends Controller
{
    public function __construct(private VersionService $versions) {}

    public function store(StoreVersionReviewRequest $request, Version $version): JsonResponse
    {
        /** @var StatelessUserContract $artista */
        $artista = $request->user();

        return (new VersionReviewResource(
            $this->versions->reviewVersion($artista, $version, $request->validated())
        ))->response()->setStatusCode(201);
    }
}
