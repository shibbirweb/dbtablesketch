<?php

use Illuminate\Foundation\Application;

// `withExceptions()` binds the handler that prints a failing migration's error.
return Application::configure(basePath: dirname(__DIR__))
    ->withExceptions()
    ->create();
