<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\BoardController;
use App\Http\Controllers\ColumnController;
use App\Http\Controllers\CardController;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Route;

// Public Route
Route::post('/login', [AuthController::class, 'login']);
Route::post('/log-error', function (Illuminate\Http\Request $request) {
    \Illuminate\Support\Facades\Log::error('Frontend Error Logged: ' . json_encode($request->all()));
    return response()->json(['success' => true]);
});

// Authenticated Routes
Route::middleware('auth:sanctum')->group(function () {
    // Custom Broadcast Auth Route for Sanctum Bearer Tokens
    Route::post('/broadcasting/auth', function (Request $request) {
        return Broadcast::auth($request);
    });

    // Current User
    Route::get('/user', function (Request $request) {
        return $request->user();
    });

    // List of all users for assignment
    Route::get('/users', function () {
        return response()->json(User::all(['id', 'name', 'email']));
    });

    // Boards
    Route::get('/boards', [BoardController::class, 'index']);
    Route::post('/boards', [BoardController::class, 'store']);
    Route::get('/boards/{id}', [BoardController::class, 'show']);

    // Columns
    Route::post('/boards/{id}/columns', [ColumnController::class, 'store']);

    // Cards
    Route::post('/columns/{id}/cards', [CardController::class, 'store']);
    Route::patch('/cards/{id}', [CardController::class, 'update']);
    Route::patch('/cards/{id}/move', [CardController::class, 'move']);
    Route::delete('/cards/{id}', [CardController::class, 'destroy']);
});
